"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Keyboard,
  Loader2,
  QrCode,
  ShieldCheck,
  Store,
  TicketCheck,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { checkInEventTicketAction } from "@/app/actions/events";
import { QrViewfinderFrame } from "@/components/brand/analog-motifs";
import { FrogLogo } from "@/components/brand/frog-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type {
  CheckInEventTicketResult,
  MappedEventError,
} from "@/lib/events/server";
import { formatCasablancaDate, formatCasablancaTime } from "@/lib/format";
import type { StaffDeskContext } from "@/lib/staff/server";

interface StaffCheckInDeskProps {
  desk: StaffDeskContext;
  locale: "fr" | "en";
}

interface DetectedBarcode {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect(source: ImageBitmapSource): Promise<DetectedBarcode[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
}

type InputMode = "camera" | "manual";

type CameraStatus =
  | "idle"
  | "starting"
  | "scanning"
  | "unsupported"
  | "denied"
  | "error";

interface CheckInRecord {
  ticketId: number;
  ticketCode: string;
  eventId: number;
  checkedInAt: string;
  storeName: string;
}

function getBarcodeDetectorCtor(): BarcodeDetectorConstructor | null {
  if (typeof window === "undefined") {
    return null;
  }
  const candidate = (
    window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
  ).BarcodeDetector;
  return typeof candidate === "function" ? candidate : null;
}

export function StaffCheckInDesk({ desk, locale }: StaffCheckInDeskProps) {
  const t = useTranslations("staff.checkIn");

  const [selectedStoreId, setSelectedStoreId] = useState<number>(
    desk.stores[0]?.id ?? 0,
  );
  const [inputMode, setInputMode] = useState<InputMode>("manual");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("idle");

  const [tokenOrCode, setTokenOrCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorAlert, setErrorAlert] = useState<{
    message: string;
    sqlstate?: string;
  } | null>(null);
  const [lastConfirmed, setLastConfirmed] = useState<CheckInRecord | null>(
    null,
  );
  const [sessionHistory, setSessionHistory] = useState<CheckInRecord[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);

  const activeStore = useMemo(
    () =>
      desk.stores.find((s) => s.id === selectedStoreId) ??
      desk.stores[0] ??
      null,
    [desk.stores, selectedStoreId],
  );

  const mapEventErrorToMessage = useCallback(
    (error: MappedEventError): string => {
      if (error.sqlstate === "P0001" || error.code === "business_rule") {
        return t("errors.alreadyCheckedIn");
      }
      if (error.sqlstate === "42501" || error.code === "unauthorized") {
        return t("errors.wrongStore");
      }
      if (error.sqlstate === "P0002" || error.code === "not_found") {
        return t("errors.notFound");
      }
      if (error.code === "conflict") {
        return t("errors.conflict");
      }
      if (error.code === "validation") {
        return t("errors.validation");
      }
      return t("errors.unknown");
    },
    [t],
  );

  const runCheckIn = useCallback(
    async (rawValue: string) => {
      const cleaned = rawValue.trim();
      if (!activeStore) {
        setErrorAlert({ message: t("noStoresAssigned") });
        return;
      }
      if (cleaned.length < 4) {
        setErrorAlert({ message: t("inputMinLength") });
        return;
      }

      setIsSubmitting(true);
      setErrorAlert(null);

      try {
        const res = await checkInEventTicketAction({
          tokenOrCode: cleaned,
          storeId: activeStore.id,
        });

        if (!res.ok) {
          setLastConfirmed(null);
          setErrorAlert({
            message: mapEventErrorToMessage(res.error),
            sqlstate: res.error.sqlstate,
          });
          return;
        }

        const data: CheckInEventTicketResult = res.data;
        const record: CheckInRecord = {
          ticketId: data.ticketId,
          ticketCode: data.ticketCode,
          eventId: data.eventId,
          checkedInAt: data.checkedInAt || new Date().toISOString(),
          storeName: activeStore.name,
        };

        setLastConfirmed(record);
        setSessionHistory((prev) => [record, ...prev].slice(0, 15));
        setTokenOrCode("");
      } catch {
        setLastConfirmed(null);
        setErrorAlert({ message: t("errors.unknown") });
      } finally {
        setIsSubmitting(false);
      }
    },
    [activeStore, mapEventErrorToMessage, t],
  );

  // Native HTTPS camera QR scanner with strict track cleanup in useEffect
  useEffect(() => {
    if (!cameraActive) {
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let scanTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanupMedia = () => {
      if (scanTimer !== null) {
        clearTimeout(scanTimer);
        scanTimer = null;
      }
      if (stream) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        stream = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };

    const startNativeScanner = async () => {
      const DetectorCtor = getBarcodeDetectorCtor();
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function" ||
        !DetectorCtor
      ) {
        if (!cancelled) {
          setCameraStatus("unsupported");
          setCameraActive(false);
        }
        return;
      }

      setCameraStatus("starting");

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });

        if (cancelled) {
          cleanupMedia();
          return;
        }

        const videoEl = videoRef.current;
        if (!videoEl) {
          cleanupMedia();
          setCameraStatus("error");
          setCameraActive(false);
          return;
        }

        videoEl.srcObject = stream;
        await videoEl.play();

        if (cancelled) {
          cleanupMedia();
          return;
        }

        const detector = new DetectorCtor({ formats: ["qr_code"] });
        setCameraStatus("scanning");

        const scanFrame = async () => {
          if (cancelled || !videoRef.current) {
            return;
          }

          if (videoRef.current.readyState >= 2) {
            try {
              const detected = await detector.detect(videoRef.current);
              const firstValue = detected
                .map((item) => item.rawValue?.trim() ?? "")
                .find((val) => val.length > 0);

              if (firstValue && !cancelled) {
                cleanupMedia();
                setCameraActive(false);
                setCameraStatus("idle");
                setTokenOrCode(firstValue);
                void runCheckIn(firstValue);
                return;
              }
            } catch {
              // Ignore transient frame decode errors while focusing
            }
          }

          if (!cancelled) {
            scanTimer = setTimeout(() => {
              void scanFrame();
            }, 250);
          }
        };

        scanTimer = setTimeout(() => {
          void scanFrame();
        }, 250);
      } catch (err) {
        cleanupMedia();
        if (!cancelled) {
          const errName = err instanceof Error ? err.name : "";
          setCameraStatus(errName === "NotAllowedError" ? "denied" : "error");
          setCameraActive(false);
        }
      }
    };

    void startNativeScanner();

    return () => {
      cancelled = true;
      cleanupMedia();
    };
  }, [cameraActive, runCheckIn]);

  function handleModeSwitch(mode: InputMode) {
    setInputMode(mode);
    if (mode === "manual") {
      setCameraActive(false);
      setCameraStatus("idle");
      setTimeout(() => manualInputRef.current?.focus(), 0);
    } else {
      setCameraActive(true);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runCheckIn(tokenOrCode);
  }

  function handleScanNext() {
    setLastConfirmed(null);
    setErrorAlert(null);
    setTokenOrCode("");
    if (inputMode === "camera") {
      setCameraActive(true);
    } else {
      manualInputRef.current?.focus();
    }
  }

  const cameraStatusText = useMemo(() => {
    switch (cameraStatus) {
      case "starting":
        return t("cameraStarting");
      case "scanning":
        return t("cameraScanning");
      case "unsupported":
        return t("cameraUnsupported");
      case "denied":
        return t("cameraDenied");
      case "error":
        return t("cameraError");
      default:
        return t("cameraStopped");
    }
  }, [cameraStatus, t]);

  return (
    <div className="space-y-6">
      {/* Header & Store selector */}
      <div className="rounded-2xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-start gap-4">
            <FrogLogo variant="icon" size="md" className="mt-0.5 hidden sm:inline-flex" />
            <div className="space-y-1">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-frog-espresso">
                {t("eyebrow")}
              </p>
              <h1 className="font-display text-2xl font-extrabold text-frog-ink sm:text-3xl">
                {t("title")}
              </h1>
              <p className="text-sm text-frog-ink/80">{t("subtitle")}</p>
              <p className="font-mono text-xs text-frog-espresso">
                {t("operatorLine", { name: desk.staffFullName })}
              </p>
            </div>
          </div>

          {desk.stores.length > 0 ? (
            <div className="w-full space-y-1 sm:w-64">
              <Label
                htmlFor="checkin-store-select"
                className="inline-flex items-center gap-1.5 font-mono text-xs uppercase text-frog-espresso"
              >
                <Store className="h-3.5 w-3.5" aria-hidden="true" />
                {t("storeLabel")}
              </Label>
              <select
                id="checkin-store-select"
                value={selectedStoreId}
                onChange={(e) => setSelectedStoreId(Number(e.target.value))}
                className="flex h-11 w-full rounded-md border-2 border-frog-ink bg-frog-cream px-3 text-sm font-semibold text-frog-ink shadow-frog-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
              >
                {desk.stores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name} ({store.city})
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>
      </div>

      {desk.stores.length === 0 ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border-2 border-red-700 bg-red-50 p-4 text-sm text-red-900"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span>{t("noStoresAssigned")}</span>
        </div>
      ) : null}

      {/* Two-Column Counter Desk */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: QR Camera / Manual Ticket Entry */}
        <Card className="border-2 border-frog-ink bg-frog-paper shadow-frog lg:col-span-6">
          <CardHeader className="space-y-2 border-b-2 border-frog-ink bg-frog-cream">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 font-display text-lg font-extrabold text-frog-ink">
                <TicketCheck
                  className="h-5 w-5 text-frog-forest"
                  aria-hidden="true"
                />
                {t("scannerTitle")}
              </CardTitle>
              <Badge variant="outline" className="font-mono text-[10px]">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                {t("zeroPiiBadge")}
              </Badge>
            </div>
            <CardDescription className="text-xs text-frog-ink/80 sm:text-sm">
              {t("scannerSubtitle")}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5 pt-5">
            {/* Mode Switcher */}
            <div
              role="group"
              aria-label={t("inputModeLabel")}
              className="grid grid-cols-2 gap-2"
            >
              <Button
                type="button"
                variant={inputMode === "camera" ? "lime" : "outline"}
                size="default"
                aria-pressed={inputMode === "camera"}
                onClick={() => handleModeSwitch("camera")}
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                {t("modeCamera")}
              </Button>
              <Button
                type="button"
                variant={inputMode === "manual" ? "lime" : "outline"}
                size="default"
                aria-pressed={inputMode === "manual"}
                onClick={() => handleModeSwitch("manual")}
              >
                <Keyboard className="h-4 w-4" aria-hidden="true" />
                {t("modeManual")}
              </Button>
            </div>

            {/* Camera Viewport */}
            {inputMode === "camera" ? (
              <div className="space-y-3">
                <div className="rounded-xl border-2 border-frog-ink bg-frog-forest p-2 shadow-frog-sm">
                  <QrViewfinderFrame
                    variant="lime"
                    showTopAccent
                    contentClassName="w-full"
                  >
                    <div className="relative w-full overflow-hidden rounded-lg border-2 border-frog-ink bg-frog-forest/95">
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        aria-label={t("cameraViewportLabel")}
                        className="aspect-video w-full object-cover"
                      />
                      {!cameraActive ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-frog-forest/90 p-4 text-center text-frog-cream">
                          <CameraOff
                            className="h-8 w-8 text-frog-lime"
                            aria-hidden="true"
                          />
                          <p className="max-w-xs text-xs text-frog-cream/90">
                            {cameraStatusText}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </QrViewfinderFrame>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-frog-espresso">
                    {cameraStatusText}
                  </p>
                  {cameraActive ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setCameraActive(false);
                        setCameraStatus("idle");
                      }}
                    >
                      <CameraOff className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("stopCamera")}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      onClick={() => setCameraActive(true)}
                    >
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("startCamera")}
                    </Button>
                  )}
                </div>
              </div>
            ) : null}

            {/* Manual Entry Form (always usable as fallback) */}
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="space-y-1.5">
                <Label
                  htmlFor="ticket-token-input"
                  className="font-mono text-xs uppercase text-frog-espresso"
                >
                  {t("manualInputLabel")}
                </Label>
                <Input
                  ref={manualInputRef}
                  id="ticket-token-input"
                  type="text"
                  value={tokenOrCode}
                  onChange={(e) => setTokenOrCode(e.target.value)}
                  placeholder={t("manualInputPlaceholder")}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={isSubmitting || !activeStore}
                  className="h-11 border-2 border-frog-ink bg-frog-cream font-mono text-sm"
                />
                <p className="text-xs text-frog-espresso">
                  {t("manualInputHint")}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  variant="lime"
                  size="lg"
                  className="flex-1"
                  disabled={isSubmitting || !activeStore}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                      {t("submitting")}
                    </>
                  ) : (
                    <>
                      <QrCode className="h-4 w-4" aria-hidden="true" />
                      {t("submitButton")}
                    </>
                  )}
                </Button>
                {(lastConfirmed || errorAlert || tokenOrCode) ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={handleScanNext}
                  >
                    {t("clearResult")}
                  </Button>
                ) : null}
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Right: Check-in Result & Session Log */}
        <div className="space-y-6 lg:col-span-6">
          <Card className="border-2 border-frog-ink bg-frog-paper shadow-frog">
            <CardHeader className="border-b-2 border-frog-ink bg-frog-cream">
              <CardTitle className="font-display text-lg font-extrabold text-frog-ink">
                {t("resultTitle")}
              </CardTitle>
            </CardHeader>

            <CardContent className="p-5" aria-live="polite">
              {errorAlert ? (
                <div
                  role="alert"
                  className="space-y-3 rounded-xl border-2 border-red-700 bg-red-50 p-4 text-red-900"
                >
                  <div className="flex items-start gap-2.5">
                    <XCircle
                      className="mt-0.5 h-5 w-5 shrink-0 text-red-700"
                      aria-hidden="true"
                    />
                    <div className="space-y-1">
                      <p className="text-sm font-bold">{errorAlert.message}</p>
                      {errorAlert.sqlstate ? (
                        <p className="font-mono text-[11px] uppercase text-red-700/80">
                          SQLSTATE: {errorAlert.sqlstate}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : lastConfirmed ? (
                <div className="space-y-4 rounded-xl border-2 border-frog-ink bg-frog-lime/35 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-display text-lg font-extrabold text-frog-forest">
                      <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                      {t("confirmedTitle")}
                    </span>
                    <Badge
                      variant="default"
                      className="font-mono text-[10px] uppercase"
                    >
                      {t("confirmedBadge")}
                    </Badge>
                  </div>

                  <dl className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-frog-ink/25 bg-frog-paper p-3">
                      <dt className="font-mono text-[10px] uppercase tracking-wider text-frog-espresso">
                        {t("ticketCodeLabel")}
                      </dt>
                      <dd className="mt-0.5 font-mono text-base font-extrabold text-frog-forest">
                        {lastConfirmed.ticketCode}
                      </dd>
                    </div>

                    <div className="rounded-lg border border-frog-ink/25 bg-frog-paper p-3">
                      <dt className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-frog-espresso">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {t("checkedInAtLabel")}
                      </dt>
                      <dd className="mt-0.5 font-mono text-sm font-bold text-frog-ink">
                        {formatCasablancaDate(
                          lastConfirmed.checkedInAt,
                          locale,
                        )}{" "}
                        ·{" "}
                        {formatCasablancaTime(
                          lastConfirmed.checkedInAt,
                          locale,
                        )}
                      </dd>
                    </div>
                  </dl>

                  <p className="font-mono text-xs text-frog-espresso">
                    {t("storeConfirmedLabel")}: {lastConfirmed.storeName}
                  </p>

                  <Button
                    type="button"
                    variant="default"
                    size="default"
                    className="w-full"
                    onClick={handleScanNext}
                  >
                    {t("scanNextButton")}
                  </Button>
                </div>
              ) : (
                <div className="rounded-xl border-2 border-dashed border-frog-ink/30 bg-frog-cream p-6 text-center">
                  <p className="font-display text-base font-bold text-frog-ink">
                    {t("resultEmptyTitle")}
                  </p>
                  <p className="mt-1 text-sm text-frog-ink/75">
                    {t("resultEmptyBody")}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Session Check-in Log */}
          {sessionHistory.length > 0 ? (
            <Card className="border-2 border-frog-ink bg-frog-paper shadow-frog-sm">
              <CardHeader className="flex flex-row items-center justify-between gap-2 border-b-2 border-frog-ink bg-frog-cream py-3">
                <CardTitle className="font-mono text-xs font-bold uppercase tracking-wider text-frog-ink">
                  {t("sessionHistoryTitle")}
                </CardTitle>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {t("sessionHistoryCount", { count: sessionHistory.length })}
                </Badge>
              </CardHeader>
              <CardContent className="divide-y divide-frog-ink/15 p-0">
                {sessionHistory.map((item) => (
                  <div
                    key={`${item.ticketId}-${item.checkedInAt}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                  >
                    <span className="font-mono font-bold text-frog-forest">
                      {item.ticketCode}
                    </span>
                    <span className="font-mono text-frog-espresso">
                      {formatCasablancaTime(item.checkedInAt, locale)} ·{" "}
                      {item.storeName}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
