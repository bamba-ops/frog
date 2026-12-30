"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Coffee,
  Download,
  Gift,
  History,
  Info,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Smile,
  Sparkles,
  Tag,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  releaseRewardHoldAction,
  reserveRewardHoldAction,
} from "@/app/actions/loyalty";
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
import {
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
} from "@/lib/format";
import type { LoyaltyScope, RewardConfig } from "@/lib/loyalty/schemas";
import type {
  ActiveRedemptionHoldSnapshot,
  LoyaltyErrorCode,
  MemberWalletSnapshot,
} from "@/lib/loyalty/server";

type ScopeFilter = "all" | "cafe" | "merch";

interface WalletDashboardProps {
  snapshot: MemberWalletSnapshot;
  locale: "fr" | "en";
}

function toValidScopes(raw: readonly string[]): LoyaltyScope[] {
  return raw.filter(
    (scope): scope is LoyaltyScope =>
      scope === "drink" || scope === "food" || scope === "merch",
  );
}

function matchesScopeFilter(
  reward: RewardConfig,
  filter: ScopeFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "cafe") {
    return (
      reward.eligibleScopes.includes("drink") ||
      reward.eligibleScopes.includes("food")
    );
  }
  return reward.eligibleScopes.includes("merch");
}

function getRewardTitle(reward: RewardConfig, locale: "fr" | "en"): string {
  return locale === "en" ? reward.titleEn : reward.titleFr;
}

function getRewardDescription(
  reward: RewardConfig,
  locale: "fr" | "en",
): string | null {
  const desc = locale === "en" ? reward.descriptionEn : reward.descriptionFr;
  return desc && desc.trim().length > 0 ? desc : null;
}

function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function WalletDashboard({ snapshot, locale }: WalletDashboardProps) {
  const t = useTranslations("club.wallet");
  const router = useRouter();

  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>("all");
  const [localHold, setLocalHold] =
    useState<ActiveRedemptionHoldSnapshot | null>(null);
  const [sessionQr, setSessionQr] = useState<{
    holdId: number;
    qrDataUrl: string;
  } | null>(null);
  const [releasedHoldId, setReleasedHoldId] = useState<number | null>(null);
  const [reservingRewardId, setReservingRewardId] = useState<number | null>(
    null,
  );
  const [isReleasing, setIsReleasing] = useState(false);
  const [errorCode, setErrorCode] = useState<LoyaltyErrorCode | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  const displayedHold: ActiveRedemptionHoldSnapshot | null = useMemo(() => {
    if (localHold) {
      return localHold;
    }
    if (snapshot.activeHold && snapshot.activeHold.id !== releasedHoldId) {
      return snapshot.activeHold;
    }
    return null;
  }, [localHold, snapshot.activeHold, releasedHoldId]);

  const displayedQrDataUrl =
    displayedHold && sessionQr && sessionQr.holdId === displayedHold.id
      ? sessionQr.qrDataUrl
      : null;

  useEffect(() => {
    if (!displayedHold?.expiresAt) {
      setSecondsLeft(null);
      return;
    }

    const updateCountdown = () => {
      const diff = Math.max(
        0,
        Math.floor(
          (new Date(displayedHold.expiresAt).getTime() - Date.now()) / 1000,
        ),
      );
      setSecondsLeft(diff);
    };

    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [displayedHold?.expiresAt]);

  const isHoldExpired = secondsLeft !== null && secondsLeft === 0;
  const hasUnexpiredHold = displayedHold !== null && !isHoldExpired;
  const isMembershipActive = snapshot.membershipStatus === "active";
  const isBusy = reservingRewardId !== null || isReleasing;

  const filteredRewards = useMemo(
    () =>
      snapshot.rewards.filter((reward) =>
        matchesScopeFilter(reward, scopeFilter),
      ),
    [snapshot.rewards, scopeFilter],
  );

  const availableNowCount = useMemo(
    () =>
      snapshot.rewards.filter(
        (reward) => snapshot.pointsAvailable >= reward.pointsCost,
      ).length,
    [snapshot.rewards, snapshot.pointsAvailable],
  );

  const activeHoldReward = useMemo(() => {
    if (!displayedHold) return null;
    return (
      snapshot.rewards.find((reward) => reward.id === displayedHold.rewardId) ??
      null
    );
  }, [displayedHold, snapshot.rewards]);

  function getErrorMessage(code: LoyaltyErrorCode): string {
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
  }

  function getScopeLabel(scope: LoyaltyScope): string {
    switch (scope) {
      case "drink":
        return t("scopes.drink");
      case "food":
        return t("scopes.food");
      case "merch":
        return t("scopes.merch");
    }
  }

  function getLedgerTypeLabel(entryType: string): string {
    switch (entryType) {
      case "earn":
        return t("ledgerTypes.earn");
      case "redeem":
        return t("ledgerTypes.redeem");
      case "refund_reversal":
        return t("ledgerTypes.refundReversal");
      case "redemption_restore":
        return t("ledgerTypes.redemptionRestore");
      case "bonus":
        return t("ledgerTypes.bonus");
      case "expiry":
        return t("ledgerTypes.expiry");
      case "admin_adjustment":
        return t("ledgerTypes.adminAdjustment");
      default:
        return t("ledgerTypes.unknown");
    }
  }

  async function handleReserveReward(reward: RewardConfig) {
    if (isBusy) return;
    setErrorCode(null);
    setReservingRewardId(reward.id);

    try {
      const idempotencyKey =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `hold-${reward.id}-${Date.now()}`;

      const result = await reserveRewardHoldAction({
        rewardId: reward.id,
        idempotencyKey,
      });

      if (!result.ok) {
        setErrorCode(result.error.code);
        return;
      }

      const nextHold: ActiveRedemptionHoldSnapshot = {
        id: result.data.holdId,
        rewardId: reward.id,
        ruleVersionId: snapshot.rule.id ?? snapshot.rule.versionNumber,
        pointsReserved: result.data.pointsReserved,
        discountCentimes: result.data.discountCentimes,
        minSpendCentimes: result.data.minSpendCentimes,
        eligibleScopes: toValidScopes(result.data.eligibleScopes),
        status: result.data.status,
        expiresAt: result.data.expiresAt,
        createdAt: new Date().toISOString(),
      };

      setReleasedHoldId(null);
      setLocalHold(nextHold);
      if (result.data.qrDataUrl) {
        setSessionQr({
          holdId: result.data.holdId,
          qrDataUrl: result.data.qrDataUrl,
        });
      }
      router.refresh();
    } catch {
      setErrorCode("unknown");
    } finally {
      setReservingRewardId(null);
    }
  }

  async function handleReleaseHold(holdId: number) {
    if (isBusy) return;
    setErrorCode(null);
    setIsReleasing(true);

    try {
      const result = await releaseRewardHoldAction({ holdId });
      if (!result.ok) {
        setErrorCode(result.error.code);
        return;
      }

      setLocalHold(null);
      setSessionQr(null);
      setReleasedHoldId(holdId);
      router.refresh();
    } catch {
      setErrorCode("unknown");
    } finally {
      setIsReleasing(false);
    }
  }

  function handleExportTxt() {
    const lines = [
      "FROG COFFEE CLUB — PUNCH LEDGER",
      `Member ID: ${snapshot.memberCode}`,
      `Available Points: ${snapshot.pointsAvailable} PTS`,
      `Held Points: ${snapshot.pointsHeld} PTS`,
      `Carry Forward: ${formatMad(snapshot.spendCarryCentimes, { locale })}`,
      `Lifetime Earned: ${snapshot.lifetimePointsEarned} PTS`,
      "Timezone: Africa/Casablanca",
      "----------------------------------------",
      ...snapshot.ledger.map((entry) => {
        const delta =
          entry.pointsDelta >= 0
            ? `+${entry.pointsDelta}`
            : `${entry.pointsDelta}`;
        const date = formatCasablancaDate(entry.createdAt, locale);
        const time = formatCasablancaTime(entry.createdAt, locale);
        const reason = entry.reason ? ` — ${entry.reason}` : "";
        return `[${date} ${time}] ${getLedgerTypeLabel(entry.entryType)}: ${delta} pts (Bal: ${entry.balanceAfter} pts)${reason}`;
      }),
    ];

    const blob = new Blob([lines.join("\n")], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `frog-ledger-${snapshot.memberCode.toLowerCase()}.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Page Header Strip */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <FrogLogo variant="icon" surface="light" size="sm" />
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-frog-espresso">
              {t("eyebrow")}
            </p>
            <h1 className="font-display text-2xl font-bold leading-tight text-frog-ink sm:text-3xl">
              {t("title")}
            </h1>
          </div>
        </div>
        <Badge variant="default" className="shrink-0">
          {t("livePassBadge")}
        </Badge>
      </header>

      {/* Error Alert Banner */}
      {errorCode ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border-2 border-frog-ink bg-destructive/10 p-4 text-sm text-destructive shadow-frog-sm"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{getErrorMessage(errorCode)}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setErrorCode(null)}
            className="h-8 px-2 text-destructive hover:bg-destructive/15"
          >
            {t("dismissError")}
          </Button>
        </div>
      ) : null}

      {/* Hero Balance Card (Electric Lime, Stitch v2.1_wallet_rewards.png) */}
      <section
        aria-labelledby="wallet-balance-heading"
        className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-lime text-frog-ink shadow-frog"
      >
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="default">{t("balanceBadge")}</Badge>
            <span className="font-mono text-xs font-bold tracking-wider text-frog-ink/85">
              #{snapshot.memberCode}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2
              id="wallet-balance-heading"
              className="font-display text-5xl font-bold leading-none tabular-nums sm:text-6xl"
            >
              {snapshot.pointsAvailable}
            </h2>
            <div className="min-w-0">
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-frog-ink/80">
                {t("availableLabel")}
              </p>
              <p className="font-display text-lg font-bold uppercase leading-tight">
                {t("frogPointsLabel")}
              </p>
            </div>
          </div>

          {/* Meta Row: Carry-forward, Lifetime, Held, Negative Debt */}
          <div className="mt-4 flex flex-wrap items-center gap-2 font-mono text-xs font-semibold">
            <span className="rounded-md border border-frog-ink/30 bg-frog-paper/75 px-2.5 py-1 text-frog-ink">
              {t("carryLabel", {
                amount: formatMad(snapshot.spendCarryCentimes, { locale }),
              })}
            </span>
            <span className="rounded-md border border-frog-ink/30 bg-frog-paper/75 px-2.5 py-1 text-frog-ink">
              {t("lifetimeLabel", {
                points: snapshot.lifetimePointsEarned,
              })}
            </span>
            {snapshot.pointsHeld > 0 ? (
              <Badge variant="default">
                {t("heldBadge", { points: snapshot.pointsHeld })}
              </Badge>
            ) : null}
            {snapshot.negativeDebtPoints > 0 ? (
              <Badge variant="destructive">
                <AlertTriangle className="h-3 w-3" />
                {t("debtBadge", { points: snapshot.negativeDebtPoints })}
              </Badge>
            ) : null}
          </div>

          {/* Primary CTA to Member QR Pass */}
          <div className="mt-5">
            <Button asChild variant="default" size="lg" className="w-full">
              <Link href="/club/card">
                <QrCode className="h-4 w-4 text-frog-lime" aria-hidden="true" />
                {t("redeemAtCounter")}
              </Link>
            </Button>
          </div>
        </div>

        {/* Dynamic Loyalty Rule Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-frog-ink bg-frog-paper px-5 py-3 text-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-2 font-mono font-semibold text-frog-ink">
            <RefreshCw className="h-3.5 w-3.5 shrink-0 text-frog-forest" />
            <span>
              {t("ruleRate", {
                points: snapshot.rule.pointsPerStep,
                amount: formatMad(snapshot.rule.spendStepCentimes, { locale }),
              })}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] text-frog-espresso">
              {t("noStackingNote")}
            </span>
            {snapshot.rule.status === "draft" ? (
              <Badge variant="outline">{t("draftBadge")}</Badge>
            ) : null}
          </div>
        </div>
      </section>

      {/* Active Redemption Hold Card */}
      {displayedHold ? (
        <section aria-labelledby="active-hold-heading">
          <Card className="overflow-hidden border-2 border-frog-ink bg-frog-paper shadow-frog">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-frog-ink bg-frog-forest px-5 py-3.5 text-frog-cream">
              <div className="flex min-w-0 items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0 text-frog-lime" />
                <h2
                  id="active-hold-heading"
                  className="font-display text-base font-bold leading-tight"
                >
                  {t("activeHoldTitle")}
                </h2>
              </div>
              <Badge variant={isHoldExpired ? "destructive" : "lime"}>
                <Clock className="h-3 w-3" />
                {isHoldExpired
                  ? t("holdExpiredBadge")
                  : secondsLeft !== null
                    ? formatCountdown(secondsLeft)
                    : "--:--"}
              </Badge>
            </div>

            <CardContent className="p-5 sm:p-6">
              <div className="grid gap-5 md:grid-cols-[1fr_auto] md:items-center">
                <div className="min-w-0 space-y-3">
                  <div>
                    <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-espresso">
                      {t("holdRewardLabel")}
                    </p>
                    <p className="mt-0.5 font-display text-xl font-bold text-frog-ink">
                      {activeHoldReward
                        ? getRewardTitle(activeHoldReward, locale)
                        : t("holdFallbackTitle")}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Badge variant="lime">
                      {t("holdPointsReserved", {
                        points: displayedHold.pointsReserved,
                      })}
                    </Badge>
                    <Badge variant="default">
                      {t("discountLabel", {
                        amount: formatMad(displayedHold.discountCentimes, {
                          locale,
                        }),
                      })}
                    </Badge>
                    <Badge variant="outline">
                      {t("minSpendLabel", {
                        amount: formatMad(displayedHold.minSpendCentimes, {
                          locale,
                        }),
                      })}
                    </Badge>
                  </div>

                  {displayedHold.eligibleScopes.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {displayedHold.eligibleScopes.map((scope) => (
                        <Badge key={scope} variant="sage">
                          {getScopeLabel(scope)}
                        </Badge>
                      ))}
                    </div>
                  ) : null}

                  <p className="font-mono text-xs text-frog-espresso">
                    {isHoldExpired
                      ? t("holdExpiredText")
                      : secondsLeft !== null
                        ? t("holdExpiresIn", {
                            time: formatCountdown(secondsLeft),
                          })
                        : t("holdCalculating")}
                  </p>

                  {!displayedQrDataUrl ? (
                    <div className="rounded-xl border-2 border-dashed border-frog-ink/35 bg-frog-cream p-3.5 text-xs text-frog-ink">
                      <div className="flex items-start gap-2">
                        <Info className="mt-0.5 h-4 w-4 shrink-0 text-frog-forest" />
                        <div className="space-y-1">
                          <p className="font-semibold">
                            {t("holdQrNotPersistedTitle")}
                          </p>
                          <p className="text-frog-espresso">
                            {t("holdQrNotPersistedBody")}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  <div className="pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleReleaseHold(displayedHold.id)}
                    >
                      {isReleasing ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <XCircle className="h-4 w-4" />
                      )}
                      {isReleasing ? t("releasingHold") : t("releaseHold")}
                    </Button>
                  </div>
                </div>

                {/* Opaque QR Display (only present immediately after creation) */}
                {displayedQrDataUrl ? (
                  <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-frog-ink bg-frog-cream p-4 text-center">
                    <QrViewfinderFrame
                      variant="ink"
                      showTopAccent
                      className="max-w-[240px]"
                    >
                      <div className="aspect-square w-full max-w-[210px] rounded-lg border-2 border-frog-ink bg-frog-paper p-2 shadow-frog-sm">
                        <Image
                          src={displayedQrDataUrl}
                          alt={t("holdQrAlt")}
                          width={220}
                          height={220}
                          unoptimized
                          className="h-full w-full select-none object-contain"
                        />
                      </div>
                    </QrViewfinderFrame>
                    <Badge variant="outline">
                      <ShieldCheck className="h-3 w-3 text-frog-forest" aria-hidden="true" />
                      {t("opaqueQrBadge")}
                    </Badge>
                    <span className="inline-flex items-center rounded-full border-2 border-frog-ink bg-frog-lime px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-frog-ink">
                      {t("showAtCounter")}
                    </span>
                  </div>
                ) : null}
              </div>
            </CardContent>
          </Card>
        </section>
      ) : null}

      {/* Rewards Catalog Section */}
      <section aria-labelledby="rewards-catalog-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2
              id="rewards-catalog-heading"
              className="font-display text-xl font-bold uppercase tracking-tight text-frog-ink sm:text-2xl"
            >
              {t("rewardsTitle")}
            </h2>
            <p className="text-sm text-frog-espresso">{t("rewardsSubtitle")}</p>
          </div>
          <Badge variant="sage">
            {t("rewardsAvailableCount", { count: availableNowCount })}
          </Badge>
        </div>

        {!isMembershipActive ? (
          <div
            role="status"
            className="rounded-xl border-2 border-frog-ink bg-frog-cream p-3.5 text-sm font-medium text-frog-espresso"
          >
            {t("membershipInactiveNotice")}
          </div>
        ) : null}

        {/* Accessible Scope Filter Pills */}
        <div
          role="group"
          aria-label={t("filters.groupLabel")}
          className="flex flex-wrap gap-2"
        >
          {(
            [
              { key: "all", label: t("filters.all"), icon: Gift },
              { key: "cafe", label: t("filters.cafe"), icon: Coffee },
              { key: "merch", label: t("filters.merch"), icon: ShoppingBag },
            ] as const
          ).map(({ key, label, icon: Icon }) => {
            const isActive = scopeFilter === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={isActive}
                onClick={() => setScopeFilter(key)}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border-2 border-frog-ink px-4 py-1.5 font-mono text-xs font-bold uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                  isActive
                    ? "bg-frog-lime text-frog-ink shadow-frog-sm"
                    : "bg-frog-paper text-frog-ink hover:bg-frog-sage/35"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        {/* Rewards Grid */}
        {filteredRewards.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-center">
              <p className="font-display text-base font-bold text-frog-ink">
                {t("rewardsEmptyTitle")}
              </p>
              <p className="mt-1 text-sm text-frog-espresso">
                {t("rewardsEmptyBody")}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredRewards.map((reward) => {
              const title = getRewardTitle(reward, locale);
              const description = getRewardDescription(reward, locale);
              const hasEnoughPoints =
                snapshot.pointsAvailable >= reward.pointsCost;
              const pointsMissing = Math.max(
                0,
                reward.pointsCost - snapshot.pointsAvailable,
              );
              const progressPercent = Math.min(
                100,
                Math.max(
                  0,
                  Math.round(
                    (snapshot.pointsAvailable / reward.pointsCost) * 100,
                  ),
                ),
              );
              const isThisReserving = reservingRewardId === reward.id;
              const canReserve =
                isMembershipActive &&
                !hasUnexpiredHold &&
                !isBusy &&
                hasEnoughPoints;

              return (
                <Card
                  key={reward.id}
                  className="flex flex-col justify-between overflow-hidden"
                >
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={hasEnoughPoints ? "lime" : "outline"}>
                          {t("pointsCost", { points: reward.pointsCost })}
                        </Badge>
                        <Badge
                          variant={hasEnoughPoints ? "sage" : "secondary"}
                          className="font-mono text-[10px]"
                        >
                          {hasEnoughPoints
                            ? t("perkReady")
                            : t("perkNeedPoints", { points: pointsMissing })}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {reward.isDraft ? (
                          <Badge variant="secondary">{t("draftBadge")}</Badge>
                        ) : null}
                        <Badge variant="default">
                          <Tag className="h-3 w-3" aria-hidden="true" />
                          {t("discountLabel", {
                            amount: formatMad(reward.discountCentimes, {
                              locale,
                            }),
                          })}
                        </Badge>
                      </div>
                    </div>

                    <CardTitle className="pt-2 text-frog-ink">
                      {title}
                    </CardTitle>
                    {description ? (
                      <CardDescription className="text-frog-espresso">
                        {description}
                      </CardDescription>
                    ) : null}
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded border border-frog-ink/25 bg-frog-cream px-2 py-0.5 font-mono text-[11px] font-semibold text-frog-ink">
                        {t("minSpendLabel", {
                          amount: formatMad(reward.minEligibleSpendCentimes, {
                            locale,
                          }),
                        })}
                      </span>
                      {reward.eligibleScopes.map((scope) => (
                        <Badge key={scope} variant="sage">
                          {getScopeLabel(scope)}
                        </Badge>
                      ))}
                    </div>

                    {/* Progress bar when member does not yet have enough points */}
                    {!hasEnoughPoints ? (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[11px] font-semibold text-frog-espresso">
                          <span>
                            {t("pointsMissing", { points: pointsMissing })}
                          </span>
                          <span>{progressPercent}%</span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label={t("progressAriaLabel", {
                            title,
                            current: snapshot.pointsAvailable,
                            target: reward.pointsCost,
                          })}
                          aria-valuenow={snapshot.pointsAvailable}
                          aria-valuemin={0}
                          aria-valuemax={reward.pointsCost}
                          className="h-2.5 w-full overflow-hidden rounded-full border border-frog-ink bg-frog-cream"
                        >
                          <div
                            className="h-full bg-frog-lime transition-all"
                            style={{ width: `${progressPercent}%` }}
                          />
                        </div>
                      </div>
                    ) : null}

                    <Button
                      type="button"
                      variant={canReserve ? "lime" : "outline"}
                      size="sm"
                      disabled={!canReserve}
                      onClick={() => handleReserveReward(reward)}
                      className="min-h-10 w-full"
                    >
                      {isThisReserving ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          {t("reserving")}
                        </>
                      ) : hasUnexpiredHold ? (
                        t("reserveBlockedByHold")
                      ) : !hasEnoughPoints ? (
                        <>
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          {t("insufficientPoints")}
                        </>
                      ) : (
                        t("reserveCta")
                      )}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Immutable Punch Ledger Section */}
      <section aria-labelledby="punch-ledger-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-frog-forest" aria-hidden="true" />
            <h2
              id="punch-ledger-heading"
              className="font-display text-xl font-bold uppercase tracking-tight text-frog-ink sm:text-2xl"
            >
              {t("ledgerTitle")}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-frog-espresso">
              {t("ledgerImmutableBadge")}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportTxt}
              className="min-h-9 font-mono text-xs uppercase"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {t("exportTxt")}
            </Button>
          </div>
        </div>

        <Card>
          {snapshot.ledger.length === 0 ? (
            <CardContent className="p-6 text-center">
              <p className="font-display text-base font-bold text-frog-ink">
                {t("ledgerEmptyTitle")}
              </p>
              <p className="mt-1 text-sm text-frog-espresso">
                {t("ledgerEmptyBody")}
              </p>
            </CardContent>
          ) : (
            <ul className="divide-y-2 divide-frog-ink/15">
              {snapshot.ledger.map((entry) => {
                const isPositive = entry.pointsDelta >= 0;
                const formattedDelta = isPositive
                  ? `+${entry.pointsDelta}`
                  : `${entry.pointsDelta}`;

                return (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-start justify-between gap-3 p-4 sm:px-5"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-frog-ink ${
                          isPositive
                            ? "bg-frog-lime/65 text-frog-ink"
                            : "bg-frog-cream text-frog-espresso"
                        }`}
                      >
                        {isPositive ? (
                          <ArrowUpRight className="h-4 w-4" />
                        ) : (
                          <ArrowDownLeft className="h-4 w-4" />
                        )}
                      </span>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-display text-sm font-bold text-frog-ink sm:text-base">
                            {getLedgerTypeLabel(entry.entryType)}
                          </p>
                          <span className="font-mono text-[11px] text-frog-espresso">
                            {formatCasablancaDate(entry.createdAt, locale)} ·{" "}
                            {formatCasablancaTime(entry.createdAt, locale)}
                          </span>
                        </div>

                        {entry.reason ? (
                          <p className="break-words text-xs text-frog-espresso">
                            {entry.reason}
                          </p>
                        ) : null}

                        <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-frog-espresso">
                          <span>
                            {t("balanceAfter", { points: entry.balanceAfter })}
                          </span>
                          <span>
                            {t("carryAfter", {
                              amount: formatMad(entry.carryAfterCentimes, {
                                locale,
                              }),
                            })}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span
                        className={`font-display text-lg font-bold tabular-nums ${
                          isPositive ? "text-frog-forest" : "text-destructive"
                        }`}
                      >
                        {formattedDelta}{" "}
                        <span className="font-mono text-xs uppercase">
                          {t("ptsUnit")}
                        </span>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Deadpan Verdict Strip (Stitch v2.1 Mockup #9) */}
        <div className="flex items-center gap-3 rounded-2xl border-2 border-frog-ink bg-frog-paper p-4 shadow-frog-sm">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-frog-ink bg-frog-lime text-frog-ink"
          >
            <Smile className="h-5 w-5" />
          </span>
          <p className="font-serif text-sm font-medium italic text-frog-ink sm:text-base">
            “{t("verdictQuote")}”
          </p>
        </div>
      </section>
    </div>
  );
}
