"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Gift,
  Info,
  Keyboard,
  Loader2,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  UserCheck,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  lookupMemberForStaffAction,
  reconcileManualSaleAction,
  recordCounterSaleAction,
} from "@/app/actions/staff";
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
import {
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
} from "@/lib/format";
import {
  calculatePointsEarn,
  computeEligibleScopeSubtotal,
} from "@/lib/loyalty/rules";
import type { LoyaltyScope } from "@/lib/loyalty/schemas";
import type {
  LoyaltyErrorCode,
  RecordVerifiedSaleResult,
} from "@/lib/loyalty/server";
import { parseMadInputToCentimes } from "@/lib/staff/schemas";
import type {
  StaffDeskContext,
  StaffLookupMemberResult,
} from "@/lib/staff/server";

interface StaffScannerDeskProps {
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

interface ConfirmedSaleReceipt {
  externalReceiptId: string;
  memberCode: string;
  memberFullName: string;
  storeName: string;
  result: RecordVerifiedSaleResult;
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

function createIdempotencyKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `frog-sale-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function parseOptionalMadInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return 0;
  }
  return parseMadInputToCentimes(trimmed);
}

function formatHoldCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function StaffScannerDesk({ desk, locale }: StaffScannerDeskProps) {
  const t = useTranslations("staff.scan");
  const router = useRouter();

  const [selectedStoreId, setSelectedStoreId] = useState<number>(
    desk.stores[0]?.id ?? 0,
  );
  const [inputMode, setInputMode] = useState<InputMode>("manual");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("idle");

  const [lookupQuery, setLookupQuery] = useState("");
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [member, setMember] = useState<StaffLookupMemberResult | null>(null);

  const [externalReceiptId, setExternalReceiptId] = useState("");
  const [eligibleCafeInput, setEligibleCafeInput] = useState("");
  const [eligibleMerchInput, setEligibleMerchInput] = useState("");
  const [nonEligibleInput, setNonEligibleInput] = useState("");
  const [applyHold, setApplyHold] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    createIdempotencyKey(),
  );

  const [isRecordingSale, setIsRecordingSale] = useState(false);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [confirmedReceipt, setConfirmedReceipt] =
    useState<ConfirmedSaleReceipt | null>(null);

  const [holdSecondsLeft, setHoldSecondsLeft] = useState<number | null>(null);

  const [reconcilingSaleId, setReconcilingSaleId] = useState<number | null>(
    null,
  );
  const [reconciledIds, setReconciledIds] = useState<number[]>([]);
  const [reconcileNotice, setReconcileNotice] = useState<string | null>(null);
  const [reconcileError, setReconcileError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);

  const storeMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const store of desk.stores) {
      map.set(store.id, store.name);
    }
    return map;
  }, [desk.stores]);

  const activeStore = useMemo(
    () => desk.stores.find((s) => s.id === selectedStoreId) ?? desk.stores[0] ?? null,
    [desk.stores, selectedStoreId],
  );

  const mapErrorCodeToMessage = useCallback(
    (code: LoyaltyErrorCode): string => {
      switch (code) {
        case "unauthorized":
          return t("errors.unauthorized");
        case "conflict":
          return t("errors.conflict");
        case "business_rule":
          return t("errors.businessRule");
        case "not_found":
          return t("errors.notFound");
        case "validation":
          return t("errors.validation");
        default:
          return t("errors.unknown");
      }
    },
    [t],
  );

  const formatScopeLabel = useCallback(
    (scope: LoyaltyScope): string => {
      switch (scope) {
        case "drink":
          return t("scopes.drink");
        case "food":
          return t("scopes.food");
        case "merch":
          return t("scopes.merch");
      }
    },
    [t],
  );

  const runLookup = useCallback(
    async (rawQuery: string) => {
      const trimmed = rawQuery.trim();
      if (!activeStore) {
        setLookupError(t("noStoresAssigned"));
        return;
      }
      if (trimmed.length < 3) {
        setLookupError(t("lookupMinLength"));
        return;
      }

      setIsLookingUp(true);
      setLookupError(null);
      setSaleError(null);
      setConfirmedReceipt(null);

      try {
        const res = await lookupMemberForStaffAction({
          query: trimmed,
          storeId: activeStore.id,
        });

        if (!res.ok) {
          setLookupError(mapErrorCodeToMessage(res.error.code));
          return;
        }

        setMember(res.data);
        setApplyHold(
          res.data.lookupKind === "redemption_qr" &&
            res.data.activeHold !== null,
        );
        setIdempotencyKey(createIdempotencyKey());
      } catch {
        setLookupError(t("errors.unknown"));
      } finally {
        setIsLookingUp(false);
      }
    },
    [activeStore, mapErrorCodeToMessage, t],
  );

  // Camera QR scanner lifecycle (native getUserMedia + BarcodeDetector, zero extra npm deps)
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
                setLookupQuery(firstValue);
                void runLookup(firstValue);
                return;
              }
            } catch {
              // Ignore transient frame decode errors while camera focuses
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
          const errName =
            err instanceof Error ? err.name : "";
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
  }, [cameraActive, runLookup]);

  // Active hold countdown timer
  const activeHoldExpiresAt = member?.activeHold?.expiresAt ?? null;
  useEffect(() => {
    if (!activeHoldExpiresAt) {
      return;
    }

    const expiresMs = new Date(activeHoldExpiresAt).getTime();
    const updateRemaining = () => {
      const diffSec = Math.max(0, Math.floor((expiresMs - Date.now()) / 1000));
      setHoldSecondsLeft(diffSec);
    };

    const initialTimer = setTimeout(updateRemaining, 0);
    const interval = setInterval(updateRemaining, 1000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [activeHoldExpiresAt]);

  const isHoldExpired =
    activeHoldExpiresAt !== null &&
    holdSecondsLeft !== null &&
    holdSecondsLeft <= 0;

  // Parse MAD inputs safely in integer centimes
  const parsedAmounts = useMemo(() => {
    const cafeCentimes = parseOptionalMadInput(eligibleCafeInput);
    const merchCentimes = parseOptionalMadInput(eligibleMerchInput);
    const nonEligibleCentimes = parseOptionalMadInput(nonEligibleInput);

    const cafeValid = cafeCentimes !== null;
    const merchValid = merchCentimes !== null;
    const nonEligibleValid = nonEligibleCentimes !== null;

    const safeCafe = cafeCentimes ?? 0;
    const safeMerch = merchCentimes ?? 0;
    const safeNonEligible = nonEligibleCentimes ?? 0;
    const grossCentimes = safeCafe + safeMerch + safeNonEligible;

    return {
      cafeCentimes: safeCafe,
      merchCentimes: safeMerch,
      nonEligibleCentimes: safeNonEligible,
      cafeValid,
      merchValid,
      nonEligibleValid,
      allValid: cafeValid && merchValid && nonEligibleValid,
      grossCentimes,
    };
  }, [eligibleCafeInput, eligibleMerchInput, nonEligibleInput]);

  // Evaluate active hold compatibility with entered amounts (UI guidance only; server enforces)
  const holdCheck = useMemo(() => {
    const hold = member?.activeHold ?? null;
    if (!hold) {
      return null;
    }

    const eligibleSubtotalCentimes = computeEligibleScopeSubtotal({
      eligibleCafeCentimes: parsedAmounts.cafeCentimes,
      eligibleMerchCentimes: parsedAmounts.merchCentimes,
      eligibleScopes: hold.eligibleScopes,
    });

    const shortfallCentimes = Math.max(
      0,
      hold.minSpendCentimes - eligibleSubtotalCentimes,
    );
    const wrongCategory = eligibleSubtotalCentimes === 0;
    const belowMin = eligibleSubtotalCentimes < hold.minSpendCentimes;
    const exceedsSubtotal =
      eligibleSubtotalCentimes > 0 &&
      hold.discountCentimes > eligibleSubtotalCentimes;

    const eligible =
      !isHoldExpired && !wrongCategory && !belowMin && !exceedsSubtotal;

    return {
      eligible,
      isExpired: isHoldExpired,
      wrongCategory,
      belowMin,
      exceedsSubtotal,
      eligibleSubtotalCentimes,
      shortfallCentimes,
    };
  }, [
    isHoldExpired,
    member?.activeHold,
    parsedAmounts.cafeCentimes,
    parsedAmounts.merchCentimes,
  ]);

  // Indicative live earn preview via shared loyalty rule engine
  const salePreview = useMemo(() => {
    if (!member) {
      return null;
    }

    const appliedDiscountCentimes =
      applyHold && member.activeHold && holdCheck?.eligible
        ? member.activeHold.discountCentimes
        : 0;

    const netPaidCentimes = Math.max(
      0,
      parsedAmounts.grossCentimes - appliedDiscountCentimes,
    );
    const eligibleNetSpendCentimes = Math.max(
      0,
      parsedAmounts.cafeCentimes +
        parsedAmounts.merchCentimes -
        appliedDiscountCentimes,
    );

    const earn = calculatePointsEarn({
      eligibleNetSpendCentimes,
      carryBeforeCentimes: member.spendCarryCentimes,
      negativeDebtPoints: member.negativeDebtPoints,
      rule: desk.rule,
    });

    return {
      grossCentimes: parsedAmounts.grossCentimes,
      appliedDiscountCentimes,
      netPaidCentimes,
      eligibleNetSpendCentimes,
      earn,
    };
  }, [applyHold, desk.rule, holdCheck?.eligible, member, parsedAmounts]);

  const visibleUnreconciledSales = useMemo(
    () =>
      desk.unreconciledManualSales.filter(
        (sale) => !reconciledIds.includes(sale.id),
      ),
    [desk.unreconciledManualSales, reconciledIds],
  );

  function handleModeSwitch(mode: InputMode) {
    setInputMode(mode);
    setLookupError(null);
    if (mode === "camera") {
      setCameraActive(true);
    } else {
      setCameraActive(false);
      setCameraStatus("idle");
      setTimeout(() => {
        manualInputRef.current?.focus();
      }, 0);
    }
  }

  function handleStoreChange(nextStoreId: number) {
    setSelectedStoreId(nextStoreId);
    setIdempotencyKey(createIdempotencyKey());
  }

  function handleReceiptIdChange(nextValue: string) {
    setExternalReceiptId(nextValue);
    setSaleError(null);
    setIdempotencyKey(createIdempotencyKey());
  }

  function handleResetForNextMember() {
    setMember(null);
    setLookupQuery("");
    setLookupError(null);
    setExternalReceiptId("");
    setEligibleCafeInput("");
    setEligibleMerchInput("");
    setNonEligibleInput("");
    setApplyHold(false);
    setSaleError(null);
    setConfirmedReceipt(null);
    setHoldSecondsLeft(null);
    setIdempotencyKey(createIdempotencyKey());
  }

  async function handleLookupSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await runLookup(lookupQuery);
  }

  async function handleRecordSaleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!member || !activeStore) {
      return;
    }

    const trimmedReceipt = externalReceiptId.trim();
    if (!trimmedReceipt) {
      setSaleError(t("validation.receiptRequired"));
      return;
    }

    if (!parsedAmounts.allValid) {
      setSaleError(t("validation.invalidAmount"));
      return;
    }

    if (parsedAmounts.grossCentimes <= 0) {
      setSaleError(t("validation.grossPositive"));
      return;
    }

    if (applyHold && member.activeHold && !holdCheck?.eligible) {
      setSaleError(t("validation.holdNotEligible"));
      return;
    }

    setIsRecordingSale(true);
    setSaleError(null);

    try {
      const res = await recordCounterSaleAction({
        storeId: activeStore.id,
        membershipId: member.membershipId,
        externalReceiptId: trimmedReceipt,
        eligibleCafeCentimes: parsedAmounts.cafeCentimes,
        eligibleMerchCentimes: parsedAmounts.merchCentimes,
        nonEligibleCentimes: parsedAmounts.nonEligibleCentimes,
        redemptionHoldId:
          applyHold && member.activeHold ? member.activeHold.holdId : null,
        idempotencyKey,
      });

      if (!res.ok) {
        // Keep the same idempotencyKey so network retries remain idempotent
        setSaleError(mapErrorCodeToMessage(res.error.code));
        return;
      }

      setConfirmedReceipt({
        externalReceiptId: trimmedReceipt,
        memberCode: member.memberCode,
        memberFullName: member.fullName,
        storeName: activeStore.name,
        result: res.data,
      });

      // Reflect updated server state immediately on the loaded member card
      setMember((prev) =>
        prev
          ? {
              ...prev,
              pointsAvailable: res.data.balanceAfter,
              pointsHeld:
                res.data.pointsRedeemed > 0
                  ? Math.max(0, prev.pointsHeld - res.data.pointsRedeemed)
                  : prev.pointsHeld,
              spendCarryCentimes: res.data.carryAfterCentimes,
              activeHold:
                res.data.pointsRedeemed > 0 ? null : prev.activeHold,
            }
          : null,
      );

      // Clear sale fields and rotate idempotencyKey strictly after confirmed success
      setExternalReceiptId("");
      setEligibleCafeInput("");
      setEligibleMerchInput("");
      setNonEligibleInput("");
      setApplyHold(false);
      setIdempotencyKey(createIdempotencyKey());
      router.refresh();
    } catch {
      // Preserve idempotencyKey on transient network failure
      setSaleError(t("errors.unknown"));
    } finally {
      setIsRecordingSale(false);
    }
  }

  async function handleReconcileSale(saleId: number) {
    setReconcilingSaleId(saleId);
    setReconcileError(null);
    setReconcileNotice(null);

    try {
      const res = await reconcileManualSaleAction({ saleId });
      if (!res.ok) {
        setReconcileError(mapErrorCodeToMessage(res.error.code));
        return;
      }

      setReconciledIds((prev) =>
        prev.includes(saleId) ? prev : [...prev, saleId],
      );
      setReconcileNotice(
        res.data.alreadyReconciled
          ? t("reconciliation.alreadyReconciled")
          : t("reconciliation.success"),
      );
      router.refresh();
    } catch {
      setReconcileError(t("errors.unknown"));
    } finally {
      setReconcilingSaleId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Staff Desk Header */}
      <div className="rounded-2xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-start gap-4">
            <FrogLogo variant="icon" size="md" className="mt-0.5 hidden sm:inline-flex" />
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="espresso">{t("eyebrow")}</Badge>
                <Badge variant="default">
                  {t(`roles.${desk.highestRole}`)}
                </Badge>
                {desk.rule.status === "draft" ? (
                  <Badge variant="outline">{t("draftRuleBadge")}</Badge>
                ) : null}
              </div>
              <h1 className="font-display text-2xl font-bold leading-tight text-frog-ink sm:text-3xl">
                {t("title")}
              </h1>
              <p className="text-sm text-frog-espresso">
                {t("operatorLine", {
                  name: desk.staffFullName,
                  points: desk.rule.pointsPerStep,
                  amount: formatMad(desk.rule.spendStepCentimes, { locale }),
                })}
              </p>
            </div>
          </div>

          {/* Store Selector (or single-store badge) */}
          {desk.stores.length > 1 ? (
            <div className="min-w-[220px] space-y-1">
              <Label
                htmlFor="staff-store-select"
                className="font-mono text-xs font-semibold uppercase tracking-wider text-frog-espresso"
              >
                {t("storeLabel")}
              </Label>
              <select
                id="staff-store-select"
                value={selectedStoreId}
                onChange={(e) => handleStoreChange(Number(e.target.value))}
                className="flex min-h-11 w-full rounded-md border-2 border-frog-ink bg-frog-cream px-3 py-2 text-sm font-semibold text-frog-ink shadow-frog-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
              >
                {desk.stores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name} · {store.city}
                  </option>
                ))}
              </select>
            </div>
          ) : activeStore ? (
            <div className="inline-flex min-h-10 items-center gap-2 rounded-lg border-2 border-frog-ink bg-frog-cream px-3.5 py-2 font-mono text-xs font-semibold text-frog-ink shadow-frog-sm">
              <Store className="h-4 w-4 text-frog-forest" />
              <span>
                {activeStore.name} · {activeStore.city}
              </span>
            </div>
          ) : null}
        </div>
      </div>

      {/* D005 Manual POS Mode Banner */}
      <div
        role="status"
        className="flex flex-wrap items-start gap-3 rounded-xl border-2 border-frog-ink bg-frog-paper p-4 shadow-frog-sm"
      >
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-frog-forest" />
        <div className="space-y-1">
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-frog-forest">
            {t("manualModeTitle")}
          </p>
          <p className="text-sm text-frog-ink/90">{t("manualModeBody")}</p>
        </div>
      </div>

      {desk.stores.length === 0 ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border-2 border-frog-ink bg-destructive/10 p-4 text-sm font-medium text-frog-ink"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <p>{t("noStoresAssigned")}</p>
        </div>
      ) : null}

      {/* Main Counter Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Scanner + Manual Fallback + Member Card */}
        <div className="space-y-6 lg:col-span-5">
          <Card className="border-2 border-frog-ink bg-frog-paper shadow-frog">
            <CardHeader className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <QrCode className="h-5 w-5 text-frog-forest" />
                  {t("scannerTitle")}
                </CardTitle>
                <Badge variant="sage">{t("zeroPiiBadge")}</Badge>
              </div>
              <CardDescription>{t("scannerSubtitle")}</CardDescription>

              {/* Mode Switcher: Camera / Manual */}
              <div
                role="tablist"
                aria-label={t("inputModeLabel")}
                className="grid grid-cols-2 gap-2 pt-1"
              >
                <Button
                  type="button"
                  role="tab"
                  aria-selected={inputMode === "camera"}
                  variant={inputMode === "camera" ? "default" : "outline"}
                  className="min-h-11 w-full"
                  onClick={() => handleModeSwitch("camera")}
                  disabled={desk.stores.length === 0}
                >
                  <Camera className="h-4 w-4" />
                  {t("modeCamera")}
                </Button>
                <Button
                  type="button"
                  role="tab"
                  aria-selected={inputMode === "manual"}
                  variant={inputMode === "manual" ? "default" : "outline"}
                  className="min-h-11 w-full"
                  onClick={() => handleModeSwitch("manual")}
                  disabled={desk.stores.length === 0}
                >
                  <Keyboard className="h-4 w-4" />
                  {t("modeManual")}
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Native HTTPS Camera Scanner Viewport */}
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
                          className="aspect-[4/3] w-full object-cover"
                        />
                        {cameraStatus === "scanning" ? (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 flex items-center justify-center p-6"
                          >
                            <div className="h-36 w-36 rounded-xl border-2 border-frog-lime shadow-[0_0_0_9999px_rgba(41,73,54,0.35)]" />
                          </div>
                        ) : null}
                      </div>
                    </QrViewfinderFrame>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      role="status"
                      className="font-mono text-xs font-semibold text-frog-espresso"
                    >
                      {cameraStatus === "starting" && t("cameraStarting")}
                      {cameraStatus === "scanning" && t("cameraScanning")}
                      {cameraStatus === "unsupported" &&
                        t("cameraUnsupported")}
                      {cameraStatus === "denied" && t("cameraDenied")}
                      {cameraStatus === "error" && t("cameraError")}
                      {cameraStatus === "idle" && t("cameraStopped")}
                    </span>

                    {cameraActive ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-10"
                        onClick={() => {
                          setCameraActive(false);
                          setCameraStatus("idle");
                        }}
                      >
                        <CameraOff className="h-4 w-4" />
                        {t("stopCamera")}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="lime"
                        size="sm"
                        className="min-h-10"
                        onClick={() => setCameraActive(true)}
                        disabled={desk.stores.length === 0}
                      >
                        <Camera className="h-4 w-4" />
                        {t("startCamera")}
                      </Button>
                    )}
                  </div>
                </div>
              ) : null}

              {/* Manual Fallback Form (always accessible) */}
              <form onSubmit={handleLookupSubmit} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="staff-lookup-query">
                    {t("manualQueryLabel")}
                  </Label>
                  <Input
                    ref={manualInputRef}
                    id="staff-lookup-query"
                    type="text"
                    value={lookupQuery}
                    onChange={(e) => {
                      setLookupQuery(e.target.value);
                      if (lookupError) setLookupError(null);
                    }}
                    placeholder={t("manualQueryPlaceholder")}
                    autoComplete="off"
                    spellCheck={false}
                    className="min-h-11 border-2 border-frog-ink bg-white font-mono text-sm"
                    disabled={isLookingUp || desk.stores.length === 0}
                  />
                  <p className="text-xs text-frog-espresso">
                    {t("manualQueryHint")}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="submit"
                    variant="default"
                    className="min-h-11 flex-1"
                    disabled={isLookingUp || desk.stores.length === 0}
                  >
                    {isLookingUp ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {t("searching")}
                      </>
                    ) : (
                      <>
                        <Search className="h-4 w-4" />
                        {t("searchButton")}
                      </>
                    )}
                  </Button>

                  {member ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11"
                      onClick={handleResetForNextMember}
                    >
                      <RefreshCw className="h-4 w-4" />
                      {t("clearMember")}
                    </Button>
                  ) : null}
                </div>
              </form>

              {lookupError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border-2 border-frog-ink bg-destructive/10 p-3 text-sm font-medium text-frog-ink"
                >
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                  <span>{lookupError}</span>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {/* Minimal Server-Projected Member Card */}
          {member ? (
            <Card
              aria-live="polite"
              className="border-2 border-frog-ink bg-frog-paper shadow-frog"
            >
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="default">
                    <UserCheck className="h-3 w-3" />
                    {t(`lookupKinds.${member.lookupKind}`)}
                  </Badge>
                  <Badge variant="outline">{member.memberCode}</Badge>
                </div>
                <CardTitle className="pt-1 font-display text-2xl font-bold text-frog-ink">
                  {member.fullName}
                </CardTitle>
                <CardDescription className="font-mono text-xs text-frog-ink/80">
                  {member.maskedPhone
                    ? t("maskedPhoneLabel", { phone: member.maskedPhone })
                    : t("noPhoneOnFile")}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border-2 border-frog-ink bg-frog-lime p-3 shadow-frog-sm">
                    <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-frog-ink">
                      {t("pointsAvailable")}
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold tabular-nums text-frog-ink">
                      {member.pointsAvailable} {t("ptsUnit")}
                    </p>
                  </div>

                  <div className="rounded-xl border-2 border-frog-ink bg-frog-cream p-3 shadow-frog-sm">
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-espresso">
                      {t("carryLabel")}
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold tabular-nums text-frog-ink">
                      {formatMad(member.spendCarryCentimes, { locale })}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {member.pointsHeld > 0 ? (
                    <Badge variant="espresso">
                      {t("pointsHeldBadge", { points: member.pointsHeld })}
                    </Badge>
                  ) : null}
                  {member.negativeDebtPoints > 0 ? (
                    <Badge variant="destructive">
                      {t("debtBadge", { points: member.negativeDebtPoints })}
                    </Badge>
                  ) : null}
                </div>

                {/* Active Redemption Hold Summary */}
                {member.activeHold ? (
                  <div className="space-y-2 rounded-xl border-2 border-frog-ink bg-frog-paper p-3.5 shadow-frog-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-frog-forest">
                        <Gift className="h-4 w-4" />
                        {t("activeHoldTitle")}
                      </span>
                      <Badge variant={isHoldExpired ? "destructive" : "lime"}>
                        {isHoldExpired
                          ? t("holdExpiredBadge")
                          : t("holdDiscountBadge", {
                              amount: formatMad(
                                member.activeHold.discountCentimes,
                                { locale },
                              ),
                            })}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-frog-ink">
                      <span>
                        {t("holdPointsCost", {
                          points: member.activeHold.pointsReserved,
                        })}
                      </span>
                      <span>
                        {t("holdMinSpend", {
                          amount: formatMad(
                            member.activeHold.minSpendCentimes,
                            { locale },
                          ),
                        })}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-frog-espresso">
                      <span>
                        {t("holdScopes", {
                          scopes: member.activeHold.eligibleScopes
                            .map(formatScopeLabel)
                            .join(", "),
                        })}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Clock className="h-3.5 w-3.5" />
                        {isHoldExpired
                          ? t("holdExpiredShort")
                          : holdSecondsLeft !== null
                            ? t("holdExpiresCountdown", {
                                time: formatHoldCountdown(holdSecondsLeft),
                                clock: formatCasablancaTime(
                                  member.activeHold.expiresAt,
                                  locale,
                                ),
                              })
                            : formatCasablancaTime(
                                member.activeHold.expiresAt,
                                locale,
                              )}
                      </span>
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : (
            <div className="rounded-xl border-2 border-dashed border-frog-ink/40 bg-frog-paper/70 p-6 text-center">
              <QrCode className="mx-auto h-8 w-8 text-frog-forest/60" />
              <p className="mt-2 font-display text-base font-bold text-frog-ink">
                {t("noMemberTitle")}
              </p>
              <p className="mt-1 text-sm text-frog-espresso">
                {t("noMemberBody")}
              </p>
            </div>
          )}
        </div>

        {/* Right Column: Verified Counter Sale Form & Confirmed Receipt */}
        <div className="space-y-6 lg:col-span-7">
          {/* Confirmed Sale Receipt Banner */}
          {confirmedReceipt ? (
            <Card
              role="status"
              className="border-2 border-frog-ink bg-frog-lime shadow-frog"
            >
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-lg text-frog-ink">
                    <CheckCircle2 className="h-5 w-5 text-frog-forest" />
                    {t("receipt.title")}
                  </CardTitle>
                  <div className="flex flex-wrap items-center gap-2">
                    {confirmedReceipt.result.idempotentReplay ? (
                      <Badge variant="espresso">
                        {t("receipt.idempotentReplayBadge")}
                      </Badge>
                    ) : null}
                    <Badge variant="default">
                      #{confirmedReceipt.result.saleId}
                    </Badge>
                  </div>
                </div>
                <CardDescription className="font-mono text-xs text-frog-ink/80">
                  {t("receipt.subtitle", {
                    receiptId: confirmedReceipt.externalReceiptId,
                    member: `${confirmedReceipt.memberFullName} (${confirmedReceipt.memberCode})`,
                    store: confirmedReceipt.storeName,
                  })}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-lg border-2 border-frog-ink bg-frog-paper p-3">
                    <p className="font-mono text-[10px] font-semibold uppercase text-frog-espresso">
                      {t("receipt.pointsEarned")}
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-frog-forest">
                      +{confirmedReceipt.result.pointsEarned} {t("ptsUnit")}
                    </p>
                  </div>

                  <div className="rounded-lg border-2 border-frog-ink bg-frog-paper p-3">
                    <p className="font-mono text-[10px] font-semibold uppercase text-frog-espresso">
                      {t("receipt.pointsRedeemed")}
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-frog-ink">
                      {confirmedReceipt.result.pointsRedeemed > 0
                        ? `-${confirmedReceipt.result.pointsRedeemed} ${t("ptsUnit")}`
                        : `0 ${t("ptsUnit")}`}
                    </p>
                  </div>

                  <div className="rounded-lg border-2 border-frog-ink bg-frog-paper p-3">
                    <p className="font-mono text-[10px] font-semibold uppercase text-frog-espresso">
                      {t("receipt.newBalance")}
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-frog-forest">
                      {confirmedReceipt.result.balanceAfter} {t("ptsUnit")}
                    </p>
                  </div>

                  <div className="rounded-lg border-2 border-frog-ink bg-frog-paper p-3">
                    <p className="font-mono text-[10px] font-semibold uppercase text-frog-espresso">
                      {t("receipt.newCarry")}
                    </p>
                    <p className="mt-1 font-display text-xl font-bold text-frog-ink">
                      {formatMad(confirmedReceipt.result.carryAfterCentimes, {
                        locale,
                      })}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-frog-ink/20 pt-3">
                  <p className="font-mono text-xs font-semibold text-frog-ink">
                    {t("receipt.netPaidLine", {
                      netPaid: formatMad(
                        confirmedReceipt.result.netPaidCentimes,
                        { locale },
                      ),
                      discount: formatMad(
                        confirmedReceipt.result.discountCentimes,
                        { locale },
                      ),
                    })}
                  </p>
                  <Button
                    type="button"
                    variant="default"
                    className="min-h-10"
                    onClick={handleResetForNextMember}
                  >
                    {t("receipt.nextCustomer")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {/* Counter Sale Recording Card */}
          <Card className="border-2 border-frog-ink bg-frog-paper shadow-frog">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Receipt className="h-5 w-5 text-frog-forest" />
                  {t("saleForm.title")}
                </CardTitle>
                <Badge variant="outline">{t("saleForm.sourceBadge")}</Badge>
              </div>
              <CardDescription>{t("saleForm.subtitle")}</CardDescription>
            </CardHeader>

            <CardContent>
              {!member ? (
                <div className="rounded-xl border-2 border-dashed border-frog-ink/35 bg-frog-cream/70 p-6 text-center text-sm text-frog-espresso">
                  {t("saleForm.selectMemberFirst")}
                </div>
              ) : (
                <form onSubmit={handleRecordSaleSubmit} className="space-y-5">
                  {/* Saphir Receipt Reference */}
                  <div className="space-y-1.5">
                    <Label htmlFor="staff-receipt-id">
                      {t("saleForm.receiptIdLabel")}
                    </Label>
                    <Input
                      id="staff-receipt-id"
                      type="text"
                      required
                      value={externalReceiptId}
                      onChange={(e) => handleReceiptIdChange(e.target.value)}
                      placeholder={t("saleForm.receiptIdPlaceholder")}
                      autoComplete="off"
                      spellCheck={false}
                      className="min-h-11 border-2 border-frog-ink bg-white font-mono text-sm"
                      disabled={isRecordingSale}
                    />
                    <p className="text-xs text-frog-espresso">
                      {t("saleForm.receiptIdHint")}
                    </p>
                  </div>

                  {/* Amounts in MAD */}
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="staff-amount-cafe">
                        {t("saleForm.cafeAmountLabel")}
                      </Label>
                      <Input
                        id="staff-amount-cafe"
                        type="text"
                        inputMode="decimal"
                        value={eligibleCafeInput}
                        onChange={(e) => {
                          setEligibleCafeInput(e.target.value);
                          if (saleError) setSaleError(null);
                        }}
                        placeholder="0"
                        aria-invalid={!parsedAmounts.cafeValid}
                        className="min-h-11 border-2 border-frog-ink bg-white font-mono text-sm"
                        disabled={isRecordingSale}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="staff-amount-merch">
                        {t("saleForm.merchAmountLabel")}
                      </Label>
                      <Input
                        id="staff-amount-merch"
                        type="text"
                        inputMode="decimal"
                        value={eligibleMerchInput}
                        onChange={(e) => {
                          setEligibleMerchInput(e.target.value);
                          if (saleError) setSaleError(null);
                        }}
                        placeholder="0"
                        aria-invalid={!parsedAmounts.merchValid}
                        className="min-h-11 border-2 border-frog-ink bg-white font-mono text-sm"
                        disabled={isRecordingSale}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="staff-amount-non-eligible">
                        {t("saleForm.nonEligibleAmountLabel")}
                      </Label>
                      <Input
                        id="staff-amount-non-eligible"
                        type="text"
                        inputMode="decimal"
                        value={nonEligibleInput}
                        onChange={(e) => {
                          setNonEligibleInput(e.target.value);
                          if (saleError) setSaleError(null);
                        }}
                        placeholder="0"
                        aria-invalid={!parsedAmounts.nonEligibleValid}
                        className="min-h-11 border-2 border-frog-ink bg-white font-mono text-sm"
                        disabled={isRecordingSale}
                      />
                    </div>
                  </div>

                  {/* Optional Active Hold Redemption Toggle */}
                  {member.activeHold ? (
                    <div className="space-y-3 rounded-xl border-2 border-frog-ink bg-frog-cream p-4">
                      <label
                        htmlFor="staff-apply-hold"
                        className="flex min-h-11 cursor-pointer items-start gap-3"
                      >
                        <input
                          id="staff-apply-hold"
                          type="checkbox"
                          checked={applyHold}
                          onChange={(e) => {
                            setApplyHold(e.target.checked);
                            if (saleError) setSaleError(null);
                          }}
                          disabled={isRecordingSale || isHoldExpired}
                          className="mt-1 h-5 w-5 shrink-0 accent-frog-forest"
                        />
                        <div className="space-y-1">
                          <span className="block font-display text-sm font-bold text-frog-ink">
                            {t("saleForm.applyHoldLabel", {
                              amount: formatMad(
                                member.activeHold.discountCentimes,
                                { locale },
                              ),
                              points: member.activeHold.pointsReserved,
                            })}
                          </span>
                          <span className="block text-xs text-frog-espresso">
                            {t("saleForm.applyHoldRuleHint", {
                              minSpend: formatMad(
                                member.activeHold.minSpendCentimes,
                                { locale },
                              ),
                              scopes: member.activeHold.eligibleScopes
                                .map(formatScopeLabel)
                                .join(", "),
                            })}
                          </span>
                        </div>
                      </label>

                      {/* Eligibility status feedback for the hold */}
                      {holdCheck ? (
                        <div className="font-mono text-xs">
                          {holdCheck.isExpired ? (
                            <p className="font-semibold text-destructive">
                              {t("saleForm.holdStatusExpired")}
                            </p>
                          ) : holdCheck.wrongCategory ? (
                            <p className="font-semibold text-frog-espresso">
                              {t("saleForm.holdStatusWrongCategory", {
                                scopes: member.activeHold.eligibleScopes
                                  .map(formatScopeLabel)
                                  .join(", "),
                              })}
                            </p>
                          ) : holdCheck.belowMin ? (
                            <p className="font-semibold text-frog-espresso">
                              {t("saleForm.holdStatusBelowMin", {
                                shortfall: formatMad(
                                  holdCheck.shortfallCentimes,
                                  { locale },
                                ),
                              })}
                            </p>
                          ) : holdCheck.exceedsSubtotal ? (
                            <p className="font-semibold text-destructive">
                              {t("saleForm.holdStatusExceedsSubtotal")}
                            </p>
                          ) : (
                            <p className="font-semibold text-frog-forest">
                              {t("saleForm.holdStatusEligible")}
                            </p>
                          )}
                        </div>
                      ) : null}

                      {/* Mandatory Saphir POS reminder before confirming */}
                      {applyHold ? (
                        <div
                          role="status"
                          className="flex items-start gap-2.5 rounded-lg border-2 border-frog-ink bg-frog-lime p-3 text-sm font-bold text-frog-ink"
                        >
                          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                          <p>
                            {t("saleForm.saphirDiscountReminder", {
                              amount: formatMad(
                                member.activeHold.discountCentimes,
                                { locale },
                              ),
                            })}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Live Indicative Points Preview */}
                  {salePreview ? (
                    <div className="space-y-3 rounded-xl border-2 border-frog-ink bg-frog-forest p-4 text-frog-cream shadow-frog-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-frog-lime">
                          <Sparkles className="h-4 w-4" />
                          {t("preview.title")}
                        </span>
                        <span className="font-mono text-[11px] text-frog-sage">
                          {t("preview.indicativeBadge")}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div>
                          <p className="font-mono text-[10px] uppercase text-frog-sage">
                            {t("preview.gross")}
                          </p>
                          <p className="font-display text-lg font-bold">
                            {formatMad(salePreview.grossCentimes, { locale })}
                          </p>
                        </div>

                        <div>
                          <p className="font-mono text-[10px] uppercase text-frog-sage">
                            {t("preview.netPaid")}
                          </p>
                          <p className="font-display text-lg font-bold">
                            {formatMad(salePreview.netPaidCentimes, { locale })}
                          </p>
                        </div>

                        <div>
                          <p className="font-mono text-[10px] uppercase text-frog-sage">
                            {t("preview.pointsToCredit")}
                          </p>
                          <p className="font-display text-lg font-bold text-frog-lime">
                            +{salePreview.earn.pointsCredited} {t("ptsUnit")}
                          </p>
                        </div>

                        <div>
                          <p className="font-mono text-[10px] uppercase text-frog-sage">
                            {t("preview.carryAfter")}
                          </p>
                          <p className="font-display text-lg font-bold">
                            {formatMad(salePreview.earn.carryAfterCentimes, {
                              locale,
                            })}
                          </p>
                        </div>
                      </div>

                      {salePreview.earn.debtOffset > 0 ? (
                        <p className="font-mono text-xs text-frog-lime">
                          {t("preview.debtOffsetNote", {
                            points: salePreview.earn.debtOffset,
                          })}
                        </p>
                      ) : null}

                      <p className="text-xs text-frog-sage">
                        {t("preview.serverAuthorityNote")}
                      </p>
                    </div>
                  ) : null}

                  {saleError ? (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-lg border-2 border-frog-ink bg-destructive/10 p-3 text-sm font-medium text-frog-ink"
                    >
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                      <span>{saleError}</span>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="font-mono text-[11px] text-frog-espresso">
                      {t("saleForm.idempotencyReady")}
                    </span>

                    <Button
                      type="submit"
                      variant="lime"
                      size="lg"
                      className="min-h-11 w-full sm:w-auto"
                      disabled={
                        isRecordingSale ||
                        !activeStore ||
                        !parsedAmounts.allValid ||
                        parsedAmounts.grossCentimes <= 0 ||
                        (applyHold && Boolean(member.activeHold) && !holdCheck?.eligible)
                      }
                    >
                      {isRecordingSale ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          {t("saleForm.submitting")}
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-4 w-4" />
                          {t("saleForm.submit")}
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Manager / Admin Reconciliation Section */}
      {desk.canReconcile ? (
        <Card className="border-2 border-frog-ink bg-frog-paper shadow-frog">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <ClipboardCheck className="h-5 w-5 text-frog-forest" />
                {t("reconciliation.title")}
              </CardTitle>
              <Badge variant="espresso">
                {t("reconciliation.pendingCount", {
                  count: visibleUnreconciledSales.length,
                })}
              </Badge>
            </div>
            <CardDescription>{t("reconciliation.subtitle")}</CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {reconcileNotice ? (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border-2 border-frog-ink bg-frog-lime/40 p-3 text-sm font-semibold text-frog-ink"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-frog-forest" />
                <span>{reconcileNotice}</span>
              </div>
            ) : null}

            {reconcileError ? (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border-2 border-frog-ink bg-destructive/10 p-3 text-sm font-semibold text-frog-ink"
              >
                <XCircle className="h-4 w-4 shrink-0 text-destructive" />
                <span>{reconcileError}</span>
              </div>
            ) : null}

            {visibleUnreconciledSales.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-frog-ink/35 bg-frog-cream/70 p-6 text-center">
                <CheckCircle2 className="mx-auto h-7 w-7 text-frog-forest" />
                <p className="mt-2 font-display text-base font-bold text-frog-ink">
                  {t("reconciliation.emptyTitle")}
                </p>
                <p className="mt-1 text-sm text-frog-espresso">
                  {t("reconciliation.emptyBody")}
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {visibleUnreconciledSales.map((sale) => {
                  const isBusy = reconcilingSaleId === sale.id;
                  const storeName =
                    storeMap.get(sale.storeId) ?? `#${sale.storeId}`;

                  return (
                    <li
                      key={sale.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border-2 border-frog-ink bg-frog-cream/60 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-frog-ink">
                            {sale.externalReceiptId}
                          </span>
                          <Badge variant="outline">{storeName}</Badge>
                          <span className="font-mono text-xs text-frog-espresso">
                            {formatCasablancaDate(sale.createdAt, locale)} ·{" "}
                            {formatCasablancaTime(sale.createdAt, locale)}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-frog-ink/90">
                          <span>
                            {t("reconciliation.grossLabel", {
                              amount: formatMad(sale.grossCentimes, { locale }),
                            })}
                          </span>
                          {sale.discountCentimes > 0 ? (
                            <span>
                              {t("reconciliation.discountLabel", {
                                amount: formatMad(sale.discountCentimes, {
                                  locale,
                                }),
                              })}
                            </span>
                          ) : null}
                          <span className="font-bold text-frog-forest">
                            {t("reconciliation.netLabel", {
                              amount: formatMad(sale.netPaidCentimes, {
                                locale,
                              }),
                            })}
                          </span>
                          <span>
                            {t("reconciliation.pointsEarnedLabel", {
                              points: sale.pointsEarned,
                            })}
                          </span>
                          {sale.pointsRedeemed > 0 ? (
                            <span>
                              {t("reconciliation.pointsRedeemedLabel", {
                                points: sale.pointsRedeemed,
                              })}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="default"
                        size="sm"
                        className="min-h-10 shrink-0"
                        disabled={isBusy}
                        onClick={() => void handleReconcileSale(sale.id)}
                      >
                        {isBusy ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            {t("reconciliation.reconciling")}
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-4 w-4" />
                            {t("reconciliation.markReconciled")}
                          </>
                        )}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
