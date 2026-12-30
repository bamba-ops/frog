"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  CheckCircle2,
  Coffee,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Wallet,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { issueMemberQrAction } from "@/app/actions/auth";
import {
  CassetteTapeStrip,
  PerforatedDivider,
  QrViewfinderFrame,
} from "@/components/brand/analog-motifs";
import { FrogLogo } from "@/components/brand/frog-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMad } from "@/lib/format";

interface PrivilegeItem {
  title: string;
  desc: string;
  status: string;
}

interface MemberQrCardProps {
  locale: "fr" | "en";
  fullName: string;
  memberCode: string;
  pointsAvailable: number;
  rulePointsPerStep: number;
  ruleSpendStepCentimes: number;
  ruleStatus: string;
  initialDataUrl: string | null;
  initialExpiresAt: string | null;
}

export function MemberQrCard({
  locale,
  fullName,
  memberCode,
  pointsAvailable,
  rulePointsPerStep,
  ruleSpendStepCentimes,
  ruleStatus,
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
      const diff = Math.max(
        0,
        Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(diff);
    };
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, "0");

  const rawPrivileges = t.raw("privileges.items");
  const privilegeItems: PrivilegeItem[] = Array.isArray(rawPrivileges)
    ? (rawPrivileges as PrivilegeItem[])
    : [];

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge variant="sage">{t("liveReady")}</Badge>
        <Badge variant="outline">
          <ShieldCheck className="h-3 w-3 text-frog-forest" aria-hidden="true" />
          {t("opaqueBadge")}
        </Badge>
      </div>

      {/* Main Perforated Pass Card (Stitch v2.1 Mockup #6) */}
      <section
        aria-label={t("passTitle")}
        className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog-lg"
      >
        {/* Dark Forest Pass Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-frog-ink bg-frog-forest p-4 text-frog-cream">
          <div className="flex min-w-0 items-center gap-3">
            <FrogLogo variant="icon" surface="dark" size="sm" priority />
            <div className="min-w-0">
              <h1 className="font-display text-base font-bold leading-none">
                {t("passTitle")}
              </h1>
              <p className="mt-1 truncate font-mono text-[10px] uppercase tracking-widest text-frog-lime">
                {t("passLocation")}
              </p>
            </div>
          </div>
          <Badge variant="lime" className="shrink-0">
            {t("memberStatusPill")}
          </Badge>
        </div>

        {/* Cardholder & Pool Row */}
        <div className="flex flex-wrap items-end justify-between gap-4 px-5 pt-5 pb-3">
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-frog-espresso">
              {t("cardholder")}
            </p>
            <p className="mt-1 truncate font-display text-xl font-bold text-frog-ink">
              {fullName}
            </p>
            <span className="mt-1.5 inline-block rounded border border-frog-ink/30 bg-frog-cream px-2 py-0.5 font-mono text-xs font-semibold text-frog-forest">
              ID: {memberCode}
            </span>
          </div>

          <div className="text-left sm:text-right">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-frog-espresso">
              {t("availablePool")}
            </p>
            <p className="mt-1 font-display text-3xl font-bold leading-none tabular-nums text-frog-forest">
              {pointsAvailable} <span className="text-sm">PTS</span>
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 sm:justify-end">
              <span className="font-mono text-[10px] font-semibold text-frog-espresso">
                {t("rateNote", {
                  points: rulePointsPerStep,
                  amount: formatMad(ruleSpendStepCentimes, { locale }),
                })}
              </span>
              {ruleStatus === "draft" ? (
                <Badge variant="outline" className="px-1.5 py-0 text-[9px]">
                  {t("draftBadge")}
                </Badge>
              ) : null}
            </div>
          </div>
        </div>

        {/* Perforated Tear Line */}
        <PerforatedDivider notchClassName="bg-frog-cream" />

        {/* QR Code Area with Optical Viewfinder Reticles (320px safe) */}
        <div className="flex flex-col items-center px-4 pt-3 pb-5 text-center sm:px-6">
          <QrViewfinderFrame
            variant="ink"
            showTopAccent
            className="mx-auto max-w-[280px]"
          >
            <div className="aspect-square w-full max-w-[240px] rounded-xl border-2 border-frog-ink bg-frog-paper p-2.5 shadow-frog-sm">
              {dataUrl ? (
                <Image
                  src={dataUrl}
                  alt={`FROG Member QR Pass — ${memberCode}`}
                  width={240}
                  height={240}
                  unoptimized
                  className="h-full w-full select-none object-contain"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center p-4 font-mono text-xs text-frog-espresso">
                  {t("qrPlaceholder")}
                </div>
              )}
            </div>
          </QrViewfinderFrame>

          <div className="mt-3 inline-flex max-w-full items-center gap-2 rounded-full border-2 border-frog-ink bg-frog-lime px-4 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-frog-ink shadow-frog-sm">
            <QrCode className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{t("showAtCounter")}</span>
          </div>

          <p className="mt-3 font-mono text-xs text-frog-espresso tabular-nums">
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
            className="mt-3 min-h-10"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRotating ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {isRotating ? t("rotating") : t("rotate")}
          </Button>

          <p className="mt-4 font-mono text-[10px] font-semibold uppercase tracking-widest text-frog-espresso">
            “{t("quote")}”
          </p>
        </div>

        {/* Dark Cassette Tape Footer Strip */}
        <CassetteTapeStrip
          label={t("cassetteLabel")}
          rightLabel={t("cassetteRpm")}
        />
      </section>

      {/* Real Club Action Buttons (replacing fake Apple/Google Wallet buttons per D007) */}
      <div className="grid gap-2.5 sm:grid-cols-2">
        <Button
          asChild
          variant="lime"
          size="lg"
          className="h-auto min-h-11 w-full whitespace-normal px-3.5 py-2.5 text-center leading-snug"
        >
          <Link href="/club/wallet">
            <Wallet className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t("walletCta")}</span>
          </Link>
        </Button>
        <Button
          asChild
          variant="outline"
          size="lg"
          className="h-auto min-h-11 w-full whitespace-normal px-3.5 py-2.5 text-center leading-snug"
        >
          <Link href="/club/bookings">
            <Ticket className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t("bookingsCta")}</span>
          </Link>
        </Button>
      </div>

      {/* Member Privileges Card (Mockup #6 bottom) */}
      {privilegeItems.length > 0 ? (
        <section
          aria-labelledby="member-privileges-heading"
          className="rounded-2xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <h2
              id="member-privileges-heading"
              className="flex items-center gap-2 font-display text-lg font-bold text-frog-ink"
            >
              <Coffee className="h-4 w-4 text-frog-forest" aria-hidden="true" />
              {t("privileges.title")}
            </h2>
            <Badge variant="sage" className="text-[10px]">
              {t("privileges.activeBadge")}
            </Badge>
          </div>

          <ul className="space-y-2.5">
            {privilegeItems.map((item, idx) => {
              const isDraft = item.status === "draft";
              return (
                <li
                  key={idx}
                  className="flex items-start justify-between gap-3 rounded-xl border-2 border-frog-ink/20 bg-frog-cream p-3.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-display text-sm font-bold text-frog-ink">
                      {item.title}
                    </p>
                    <p className="text-xs text-frog-espresso">{item.desc}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge
                      variant={isDraft ? "outline" : "lime"}
                      className="text-[10px]"
                    >
                      {isDraft
                        ? t("privileges.draftBadge")
                        : t("privileges.activeBadge")}
                    </Badge>
                    {!isDraft ? (
                      <CheckCircle2
                        className="h-4 w-4 text-frog-forest"
                        aria-hidden="true"
                      />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Footer Links Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-frog-ink/15 pt-3 font-mono text-[11px] uppercase tracking-wider text-frog-espresso">
        <Link
          href="/club/profile"
          className="underline-offset-4 hover:text-frog-forest hover:underline"
        >
          {t("termsLink")}
        </Link>
        <span>ID // {memberCode}</span>
        <Link
          href="/club"
          className="underline-offset-4 hover:text-frog-forest hover:underline"
        >
          {t("helpLink")}
        </Link>
      </div>
    </div>
  );
}
