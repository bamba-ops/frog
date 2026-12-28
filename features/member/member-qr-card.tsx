"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { issueMemberQrAction } from "@/app/actions/auth";
import { FrogLogo } from "@/components/brand/frog-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface MemberQrCardProps {
  fullName: string;
  memberCode: string;
  pointsAvailable: number;
  initialDataUrl: string | null;
  initialExpiresAt: string | null;
}

export function MemberQrCard({
  fullName,
  memberCode,
  pointsAvailable,
  initialDataUrl,
  initialExpiresAt,
}: MemberQrCardProps) {
  const t = useTranslations("club.card");
  const [dataUrl, setDataUrl] = useState<string | null>(initialDataUrl);
  const [expiresAt, setExpiresAt] = useState<string | null>(initialExpiresAt);
  const [secondsLeft, setSecondsLeft] = useState<number>(300);
  const [isRotating, setIsRotating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rotateToken = useCallback(async () => {
    setIsRotating(true);
    setError(null);
    const result = await issueMemberQrAction();
    if (result.ok) {
      setDataUrl(result.dataUrl);
      setExpiresAt(result.expiresAt);
    } else {
      setError(result.error);
    }
    setIsRotating(false);
  }, []);

  useEffect(() => {
    if (!expiresAt) return;
    const updateCountdown = () => {
      const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="flex items-center justify-between">
        <Badge variant="sage">{t("liveReady")}</Badge>
        <Badge variant="outline">
          <ShieldCheck className="h-3 w-3 text-frog-forest" />
          {t("opaqueBadge")}
        </Badge>
      </div>

      {/* Main Pass Card matching Stitch v2.1_member_qr_card.png */}
      <div className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog-lg">
        {/* Dark Forest Pass Header */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-frog-ink bg-frog-forest p-4 text-frog-cream">
          <div className="flex items-center gap-3">
            <FrogLogo variant="icon" surface="dark" size="sm" />
            <div>
              <p className="font-display text-base font-bold leading-none">{t("passTitle")}</p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-widest text-frog-lime">
                {t("passLocation")}
              </p>
            </div>
          </div>
          <Badge variant="lime">{t("clubBadge")}</Badge>
        </div>

        {/* Cardholder & Balance Row */}
        <div className="flex items-end justify-between gap-4 border-b-2 border-dashed border-frog-ink/25 p-5">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-frog-espresso">
              {t("cardholder")}
            </p>
            <p className="mt-1 font-display text-xl font-bold text-frog-ink">{fullName}</p>
            <span className="mt-1 inline-block rounded border border-frog-ink/25 bg-frog-cream px-2 py-0.5 font-mono text-xs font-semibold text-frog-forest">
              ID: {memberCode}
            </span>
          </div>

          <div className="text-right">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-frog-espresso">
              {t("availablePool")}
            </p>
            <p className="mt-1 font-display text-3xl font-bold leading-none text-frog-forest">
              {pointsAvailable} <span className="text-sm">PTS</span>
            </p>
          </div>
        </div>

        {/* QR Code Area */}
        <div className="flex flex-col items-center p-6 text-center">
          <div className="rounded-xl border-2 border-frog-ink bg-frog-paper p-3 shadow-frog-sm">
            {dataUrl ? (
              <Image
                src={dataUrl}
                alt={`FROG Member QR Pass — ${memberCode}`}
                width={240}
                height={240}
                unoptimized
                className="h-60 w-60 select-none"
              />
            ) : (
              <div className="flex h-60 w-60 items-center justify-center font-mono text-xs text-frog-espresso">
                {t("qrPlaceholder")}
              </div>
            )}
          </div>

          <div className="mt-4 inline-flex items-center gap-2 rounded-full border-2 border-frog-ink bg-frog-lime px-4 py-1.5 font-mono text-xs font-bold uppercase tracking-wider text-frog-ink">
            {t("showAtCounter")}
          </div>

          <p className="mt-3 font-mono text-xs text-frog-espresso">
            {secondsLeft > 0
              ? t("expiresIn", { mins, secs })
              : t("expired")}
          </p>

          {error ? (
            <p role="alert" className="mt-2 text-xs font-medium text-destructive">
              {error}
            </p>
          ) : null}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={rotateToken}
            disabled={isRotating}
            className="mt-4"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRotating ? "animate-spin" : ""}`} />
            {isRotating ? t("rotating") : t("rotate")}
          </Button>
        </div>

        {/* Analog Tape Footer Strip */}
        <div className="border-t-2 border-frog-ink bg-frog-forest px-4 py-2.5 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-frog-lime">
          {t("footerStrip")}
        </div>
      </div>
    </div>
  );
}
