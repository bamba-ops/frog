"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Coffee,
  Coins,
  Disc3,
  FileCheck2,
  QrCode,
  Receipt,
  Settings,
  ShieldAlert,
  TicketCheck,
  TrendingUp,
  UserCheck,
} from "lucide-react";
import { useTranslations } from "next-intl";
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
  AdminOverviewRichData,
  AdminOverviewSnapshot,
} from "@/lib/admin/server";
import {
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
} from "@/lib/format";
import { cn } from "@/lib/utils";

interface AdminOverviewDashboardProps {
  snapshot: AdminOverviewSnapshot;
  richData: AdminOverviewRichData;
  locale: "fr" | "en";
  todayFormatted: string;
}

type ChartMetric = "sales" | "points";

export function AdminOverviewDashboard({
  snapshot,
  richData,
  locale,
  todayFormatted,
}: AdminOverviewDashboardProps) {
  const t = useTranslations("admin.overview");
  const tCommon = useTranslations("admin.common");

  const [chartMetric, setChartMetric] = useState<ChartMetric>("sales");
  const [calcPointsRaw, setCalcPointsRaw] = useState<string>("20");

  const { kpis, actorRole } = snapshot;
  const { dailySeries, recentSales, upcomingEvents, effectiveRule, rewards } =
    richData;

  const roleLabel =
    actorRole === "admin"
      ? tCommon("roleAdmin")
      : actorRole === "manager"
        ? tCommon("roleManager")
        : tCommon("roleBarista");

  const totalPointsPool = kpis.totalPointsEarned + kpis.totalPointsRedeemed;
  const redeemedSharePct =
    totalPointsPool > 0
      ? Math.min(
          100,
          Math.round((kpis.totalPointsRedeemed / totalPointsPool) * 100),
        )
      : 0;

  const hasWindowActivity = useMemo(
    () =>
      dailySeries.some(
        (day) =>
          day.netSalesCentimes > 0 ||
          day.pointsEarned > 0 ||
          day.pointsRedeemed > 0,
      ),
    [dailySeries],
  );

  const maxSalesCentimes = useMemo(
    () => Math.max(100, ...dailySeries.map((d) => d.netSalesCentimes)),
    [dailySeries],
  );

  const maxPointsValue = useMemo(
    () =>
      Math.max(
        10,
        ...dailySeries.map((d) => Math.max(d.pointsEarned, d.pointsRedeemed)),
      ),
    [dailySeries],
  );

  const simulatedPoints = useMemo(() => {
    const parsed = Number.parseInt(calcPointsRaw, 10);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return Math.min(10_000, parsed);
  }, [calcPointsRaw]);

  const matchedReward = useMemo(() => {
    const eligible = rewards
      .filter((r) => r.isActive && r.pointsCost <= simulatedPoints)
      .sort((a, b) => b.discountCentimes - a.discountCentimes);
    return eligible[0] ?? null;
  }, [rewards, simulatedPoints]);

  const domainLinks = [
    {
      href: "/admin/members",
      title: t("quickLinks.membersTitle"),
      cta: t("quickLinks.membersCta"),
      icon: UserCheck,
      adminOnly: false,
    },
    {
      href: "/admin/catalog",
      title: t("quickLinks.catalogTitle"),
      cta: t("quickLinks.catalogCta"),
      icon: Coffee,
      adminOnly: true,
    },
    {
      href: "/admin/events",
      title: t("quickLinks.eventsTitle"),
      cta: t("quickLinks.eventsCta"),
      icon: Calendar,
      adminOnly: false,
    },
    {
      href: "/admin/audit",
      title: t("quickLinks.auditTitle"),
      cta: t("quickLinks.auditCta"),
      icon: FileCheck2,
      adminOnly: false,
    },
    {
      href: "/admin/settings",
      title: t("quickLinks.settingsTitle"),
      cta: t("quickLinks.settingsCta"),
      icon: Settings,
      adminOnly: true,
    },
  ];

  function formatDayShortLabel(dateKey: string): string {
    return formatCasablancaDate(`${dateKey}T12:00:00Z`, locale, {
      weekday: "short",
      day: "numeric",
    });
  }

  function eventStatusLabel(status: string): string {
    if (status === "published") return tCommon("published");
    if (status === "completed") return tCommon("completed");
    if (status === "cancelled") return tCommon("cancelled");
    if (status === "draft") return tCommon("draft");
    return status;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Stitch v2.1 Hero Card */}
      <section
        aria-label={t("hero.title")}
        className="rounded-2xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog sm:p-6"
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="inline-flex shrink-0 self-start rounded-xl border-2 border-frog-ink bg-frog-cream p-2.5 shadow-frog-sm">
              <FrogLogo variant="stacked" size="sm" priority />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-frog-espresso">
                  {t("hero.eyebrow")}
                </span>
                <Badge variant="default">
                  {t("roleBadge", { role: roleLabel })}
                </Badge>
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-frog-ink sm:text-3xl">
                {t("hero.title")}
              </h1>
              <p className="font-mono text-xs text-frog-espresso">
                {t("hero.shiftLabel", { date: todayFormatted })}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center lg:flex-col lg:items-end">
            <div className="inline-flex items-center gap-2 rounded-lg border-2 border-frog-ink bg-frog-forest px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-lime shadow-frog-sm">
              <Disc3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{t("hero.deckBadge")}</span>
            </div>
            <Button asChild variant="lime" size="lg">
              <Link href="/staff/scan">
                <QrCode className="h-4 w-4" aria-hidden="true" />
                <span>{t("hero.scanCta")}</span>
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Mandatory Pre-Production MFA Banner (D008) */}
      <section
        aria-label={t("mfaBanner.badge")}
        className="rounded-xl border-2 border-frog-ink bg-frog-forest p-4 text-frog-cream shadow-frog-sm sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-frog-ink bg-frog-lime text-frog-ink">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <Badge variant="lime">{t("mfaBanner.badge")}</Badge>
            <h2 className="font-display text-base font-bold text-frog-cream sm:text-lg">
              {t("mfaBanner.title")}
            </h2>
            <p className="text-sm text-frog-cream/85">{t("mfaBanner.body")}</p>
          </div>
        </div>
      </section>

      {/* 4 Primary KPI Cards (Mockup #2 layout) */}
      <section aria-label={t("title")} className="space-y-2.5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* KPI 1: Active Club Members */}
          <Card className="bg-frog-paper">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardDescription className="font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-espresso">
                {t("kpis.activeClubMembers")}
              </CardDescription>
              <UserCheck
                className="h-4 w-4 shrink-0 text-frog-forest"
                aria-hidden="true"
              />
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="font-display text-3xl font-bold tracking-tight tabular-nums text-frog-ink">
                {kpis.activeMembers}
              </p>
              <p className="font-mono text-xs text-frog-espresso">
                {t("kpis.totalMembersSub", { total: kpis.totalMembers })}
              </p>
            </CardContent>
          </Card>

          {/* KPI 2: Points Issued / Redeemed */}
          <Card className="bg-frog-paper">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardDescription className="font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-espresso">
                {t("kpis.pointsFlowTitle")}
              </CardDescription>
              <Coins
                className="h-4 w-4 shrink-0 text-frog-forest"
                aria-hidden="true"
              />
            </CardHeader>
            <CardContent className="space-y-2.5">
              <p className="font-display text-2xl font-bold tracking-tight tabular-nums text-frog-ink sm:text-3xl">
                {kpis.totalPointsEarned}{" "}
                <span className="font-mono text-sm font-semibold text-frog-espresso">
                  / {kpis.totalPointsRedeemed} pts
                </span>
              </p>
              <div
                aria-hidden="true"
                className="h-2 w-full overflow-hidden rounded-full border border-frog-ink bg-frog-cream"
              >
                <div
                  className="h-full bg-frog-lime"
                  style={{ width: `${redeemedSharePct}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-mono text-[11px] text-frog-espresso">
                  {t("kpis.pointsFlowSub", {
                    earned: kpis.totalPointsEarned,
                    redeemed: kpis.totalPointsRedeemed,
                  })}
                </span>
                {effectiveRule.status === "draft" ? (
                  <Badge variant="sage" className="text-[10px]">
                    {t("calculator.draftBadge")}
                  </Badge>
                ) : null}
              </div>
            </CardContent>
          </Card>

          {/* KPI 3: Net Bar Sales (DH) */}
          <Card className="bg-frog-paper">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardDescription className="font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-espresso">
                {t("kpis.netBarSales")}
              </CardDescription>
              <TrendingUp
                className="h-4 w-4 shrink-0 text-frog-forest"
                aria-hidden="true"
              />
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="font-display text-2xl font-bold tracking-tight tabular-nums text-frog-ink sm:text-3xl">
                {formatMad(kpis.netSalesCentimes, { locale })}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs text-frog-espresso">
                  {t("kpis.completedCountSub", {
                    count: kpis.completedSalesCount,
                  })}
                </span>
                {kpis.unreconciledManualSalesCount > 0 ? (
                  <Link
                    href="/admin/audit"
                    className="inline-flex items-center gap-1 rounded-md border border-frog-ink bg-frog-lime px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-frog-ink hover:bg-frog-lime/80"
                  >
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    {t("kpis.unreconciledAlert", {
                      count: kpis.unreconciledManualSalesCount,
                    })}
                  </Link>
                ) : null}
              </div>
            </CardContent>
          </Card>

          {/* KPI 4: Featured Dark Forest Card with Electric Lime Number */}
          <Card className="border-2 border-frog-ink bg-frog-forest text-frog-cream shadow-frog">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardDescription className="font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-sage">
                {t("kpis.publishedSessionsTitle")}
              </CardDescription>
              <Calendar
                className="h-4 w-4 shrink-0 text-frog-lime"
                aria-hidden="true"
              />
            </CardHeader>
            <CardContent className="space-y-2.5">
              <p className="font-display text-4xl font-bold tracking-tight tabular-nums text-frog-lime">
                {kpis.publishedEventsCount}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-frog-cream/20 pt-2">
                <Link
                  href="/staff/check-in"
                  className="font-mono text-xs font-semibold text-frog-lime underline-offset-4 hover:underline"
                >
                  {t("kpis.openCheckInLink")}
                </Link>
                <Link
                  href="/admin/events"
                  className="font-mono text-[11px] text-frog-sage hover:text-frog-cream"
                >
                  {t("upcomingSessions.viewEventsCta")}
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
        <p className="font-mono text-xs text-frog-espresso">
          {t("kpis.ledgerSourceNote")}
        </p>
      </section>

      {/* Middle 2-Column Analytics & Terminal Actions Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Weekly Transactions & Frog Point Liabilities (7 cols) */}
        <Card className="flex flex-col justify-between bg-frog-paper lg:col-span-7">
          <CardHeader className="space-y-3 border-b-2 border-frog-ink/15 pb-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-frog-espresso">
                  {t("chart.eyebrow")}
                </p>
                <CardTitle className="text-xl">{t("chart.title")}</CardTitle>
              </div>

              <div
                role="group"
                aria-label={t("chart.title")}
                className="flex items-center gap-1.5"
              >
                <Button
                  type="button"
                  size="sm"
                  variant={chartMetric === "sales" ? "lime" : "outline"}
                  aria-pressed={chartMetric === "sales"}
                  onClick={() => setChartMetric("sales")}
                >
                  {t("chart.tabSales")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={chartMetric === "points" ? "lime" : "outline"}
                  aria-pressed={chartMetric === "points"}
                  onClick={() => setChartMetric("points")}
                >
                  {t("chart.tabPoints")}
                </Button>
              </div>
            </div>

            {chartMetric === "points" ? (
              <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-frog-espresso">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-sm border border-frog-ink bg-frog-forest" />
                  {t("chart.earnedLegend")}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-sm border border-frog-ink bg-frog-lime" />
                  {t("chart.redeemedLegend")}
                </span>
              </div>
            ) : null}
          </CardHeader>

          <CardContent className="flex flex-1 flex-col justify-end pt-5">
            {!hasWindowActivity ? (
              <div className="bg-frog-grid flex min-h-[240px] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-frog-ink/30 bg-frog-cream p-6 text-center">
                <Receipt
                  className="h-7 w-7 text-frog-espresso"
                  aria-hidden="true"
                />
                <h3 className="font-display text-base font-bold text-frog-ink">
                  {t("chart.emptyTitle")}
                </h3>
                <p className="max-w-sm text-xs text-frog-espresso">
                  {t("chart.emptyBody")}
                </p>
              </div>
            ) : (
              <div className="bg-frog-grid rounded-xl border-2 border-frog-ink bg-frog-cream p-4">
                <div className="grid grid-cols-7 items-end gap-2 sm:gap-3">
                  {dailySeries.map((day) => {
                    const dayLabel = formatDayShortLabel(day.dateKey);
                    if (chartMetric === "sales") {
                      const heightPct =
                        day.netSalesCentimes > 0
                          ? Math.max(
                              10,
                              Math.round(
                                (day.netSalesCentimes / maxSalesCentimes) * 100,
                              ),
                            )
                          : 0;
                      const valueText = formatMad(day.netSalesCentimes, {
                        locale,
                      });
                      return (
                        <div
                          key={day.dateKey}
                          className="flex flex-col items-center gap-2"
                        >
                          <span className="truncate font-mono text-[10px] font-semibold tabular-nums text-frog-ink">
                            {day.netSalesCentimes > 0 ? valueText : "0"}
                          </span>
                          <div className="flex h-40 w-full items-end justify-center">
                            <div
                              role="img"
                              aria-label={`${dayLabel}: ${valueText}`}
                              title={`${dayLabel}: ${valueText}`}
                              className={cn(
                                "w-full max-w-[44px] rounded-t-md border-2 border-frog-ink transition-all",
                                day.netSalesCentimes === 0
                                  ? "h-1 border-dashed border-frog-ink/30 bg-transparent"
                                  : day.isToday
                                    ? "bg-frog-lime shadow-frog-sm"
                                    : "bg-frog-forest",
                              )}
                              style={
                                day.netSalesCentimes > 0
                                  ? { height: `${heightPct}%` }
                                  : undefined
                              }
                            />
                          </div>
                          <span
                            className={cn(
                              "rounded px-1.5 py-0.5 text-center font-mono text-[10px] uppercase",
                              day.isToday
                                ? "border border-frog-ink bg-frog-lime font-bold text-frog-ink"
                                : "text-frog-espresso",
                            )}
                          >
                            {day.isToday ? t("chart.todayLabel") : dayLabel}
                          </span>
                        </div>
                      );
                    }

                    const earnedPct =
                      day.pointsEarned > 0
                        ? Math.max(
                            10,
                            Math.round(
                              (day.pointsEarned / maxPointsValue) * 100,
                            ),
                          )
                        : 0;
                    const redeemedPct =
                      day.pointsRedeemed > 0
                        ? Math.max(
                            10,
                            Math.round(
                              (day.pointsRedeemed / maxPointsValue) * 100,
                            ),
                          )
                        : 0;

                    return (
                      <div
                        key={day.dateKey}
                        className="flex flex-col items-center gap-2"
                      >
                        <span className="truncate font-mono text-[10px] font-semibold tabular-nums text-frog-ink">
                          +{day.pointsEarned}/-{day.pointsRedeemed}
                        </span>
                        <div className="flex h-40 w-full items-end justify-center gap-1">
                          <div
                            role="img"
                            aria-label={`${dayLabel} ${t("chart.earnedLegend")}: ${day.pointsEarned}`}
                            className={cn(
                              "w-1/2 max-w-[20px] rounded-t border border-frog-ink",
                              day.pointsEarned > 0
                                ? "bg-frog-forest"
                                : "h-1 border-dashed border-frog-ink/25 bg-transparent",
                            )}
                            style={
                              day.pointsEarned > 0
                                ? { height: `${earnedPct}%` }
                                : undefined
                            }
                          />
                          <div
                            role="img"
                            aria-label={`${dayLabel} ${t("chart.redeemedLegend")}: ${day.pointsRedeemed}`}
                            className={cn(
                              "w-1/2 max-w-[20px] rounded-t border border-frog-ink",
                              day.pointsRedeemed > 0
                                ? "bg-frog-lime"
                                : "h-1 border-dashed border-frog-ink/25 bg-transparent",
                            )}
                            style={
                              day.pointsRedeemed > 0
                                ? { height: `${redeemedPct}%` }
                                : undefined
                            }
                          />
                        </div>
                        <span
                          className={cn(
                            "rounded px-1.5 py-0.5 text-center font-mono text-[10px] uppercase",
                            day.isToday
                              ? "border border-frog-ink bg-frog-lime font-bold text-frog-ink"
                              : "text-frog-espresso",
                          )}
                        >
                          {day.isToday ? t("chart.todayLabel") : dayLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right: Terminal Quick Actions & Read-Only Counter Calculator (5 cols) */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          <Card className="bg-frog-paper">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">
                  {t("calculator.title")}
                </CardTitle>
                {effectiveRule.status === "draft" ||
                matchedReward?.isDraft ? (
                  <Badge variant="sage">{t("calculator.draftBadge")}</Badge>
                ) : null}
              </div>
              <CardDescription className="font-mono text-xs text-frog-espresso">
                {t("calculator.ruleHint", {
                  points: effectiveRule.pointsPerStep,
                  amount: formatMad(effectiveRule.spendStepCentimes, {
                    locale,
                  }),
                })}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label
                    htmlFor="overview-calc-points"
                    className="font-mono text-[10px] uppercase tracking-wider text-frog-espresso"
                  >
                    {t("calculator.pointsLabel")}
                  </Label>
                  <Input
                    id="overview-calc-points"
                    type="number"
                    min={0}
                    max={10000}
                    step={5}
                    value={calcPointsRaw}
                    onChange={(e) => setCalcPointsRaw(e.target.value)}
                    className="h-11 border-2 border-frog-ink bg-frog-cream font-mono text-base font-bold tabular-nums"
                  />
                </div>
                <div className="flex flex-col justify-between rounded-lg border-2 border-frog-ink bg-frog-forest px-3 py-2 text-frog-lime">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-frog-sage">
                    {t("calculator.rebateLabel")}
                  </span>
                  <span className="font-display text-xl font-bold tabular-nums">
                    {matchedReward
                      ? `-${formatMad(matchedReward.discountCentimes, { locale })}`
                      : formatMad(0, { locale })}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {rewards.map((reward) => (
                  <Button
                    key={reward.id}
                    type="button"
                    size="sm"
                    variant={
                      simulatedPoints === reward.pointsCost ? "lime" : "outline"
                    }
                    onClick={() => setCalcPointsRaw(String(reward.pointsCost))}
                    className="font-mono text-xs"
                  >
                    {reward.pointsCost} pts
                  </Button>
                ))}
              </div>

              <p className="rounded-lg border border-frog-ink/25 bg-frog-cream px-3 py-2 font-mono text-xs text-frog-espresso">
                {matchedReward
                  ? `${locale === "en" ? matchedReward.titleEn : matchedReward.titleFr} · ${t(
                      "calculator.minSpendNote",
                      {
                        minSpend: formatMad(
                          matchedReward.minEligibleSpendCentimes,
                          { locale },
                        ),
                      },
                    )}`
                  : t("calculator.noRewardMatch")}
              </p>
            </CardContent>
          </Card>

          <Card className="bg-frog-paper">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                {t("calculator.terminalActionsTitle")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {domainLinks.map((domain) => {
                const Icon = domain.icon;
                return (
                  <Link
                    key={domain.href}
                    href={domain.href}
                    className="flex min-h-11 items-center justify-between gap-2 rounded-lg border-2 border-frog-ink bg-frog-cream px-3 py-2 text-sm font-semibold text-frog-ink transition-colors hover:bg-frog-lime/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon
                        className="h-4 w-4 shrink-0 text-frog-forest"
                        aria-hidden="true"
                      />
                      <span className="truncate">{domain.title}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {domain.adminOnly ? (
                        <Badge variant="espresso" className="text-[10px]">
                          {t("quickLinks.adminOnlyBadge")}
                        </Badge>
                      ) : null}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </Link>
                );
              })}
            </CardContent>
          </Card>

          <div className="rounded-xl border-2 border-frog-ink bg-frog-forest px-4 py-3 text-frog-lime shadow-frog-sm">
            <p className="font-mono text-xs font-bold uppercase tracking-wider">
              “{t("quote")}”
            </p>
          </div>
        </div>
      </div>

      {/* Bottom 2-Column Live Operations Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Live Scan & Transaction Ledger (7 cols) */}
        <Card className="overflow-hidden bg-frog-paper lg:col-span-7">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b-2 border-frog-ink/15">
            <div>
              <CardTitle className="text-lg">{t("liveLedger.title")}</CardTitle>
              <CardDescription className="text-frog-espresso">
                {t("liveLedger.subtitle")}
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/audit">
                <span>{t("liveLedger.openAuditCta")}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>

          <CardContent className="p-0">
            {recentSales.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
                <Receipt
                  className="h-7 w-7 text-frog-espresso"
                  aria-hidden="true"
                />
                <h3 className="font-display text-base font-bold text-frog-ink">
                  {t("liveLedger.emptyTitle")}
                </h3>
                <p className="max-w-sm text-xs text-frog-espresso">
                  {t("liveLedger.emptyBody")}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b-2 border-frog-ink bg-frog-forest text-frog-cream">
                      <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider">
                        {t("liveLedger.colTime")}
                      </th>
                      <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider">
                        {t("liveLedger.colMember")}
                      </th>
                      <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider">
                        {t("liveLedger.colSource")}
                      </th>
                      <th className="px-4 py-2.5 text-right font-mono text-[11px] uppercase tracking-wider">
                        {t("liveLedger.colPoints")}
                      </th>
                      <th className="px-4 py-2.5 text-right font-mono text-[11px] uppercase tracking-wider">
                        {t("liveLedger.colTotal")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-frog-ink/15">
                    {recentSales.map((sale) => (
                      <tr
                        key={sale.id}
                        className="transition-colors hover:bg-frog-sage/20"
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-frog-espresso">
                          {formatCasablancaTime(sale.createdAt, locale)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-frog-ink">
                            {sale.memberFullName}
                          </p>
                          <p className="font-mono text-[11px] text-frog-espresso">
                            {sale.memberCode} · {sale.externalReceiptId}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <Badge
                            variant={
                              sale.source === "staff_manual" ? "sage" : "lime"
                            }
                          >
                            {sale.source === "staff_manual"
                              ? t("liveLedger.sourceManual")
                              : t("liveLedger.sourcePos")}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs font-bold tabular-nums">
                          {sale.pointsEarned > 0 ? (
                            <span className="text-frog-forest">
                              +{sale.pointsEarned}
                            </span>
                          ) : null}
                          {sale.pointsRedeemed > 0 ? (
                            <span className="ml-1.5 text-destructive">
                              -{sale.pointsRedeemed}
                            </span>
                          ) : null}
                          {sale.pointsEarned === 0 && sale.pointsRedeemed === 0
                            ? "0"
                            : null}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs font-bold tabular-nums text-frog-ink">
                          {formatMad(sale.netPaidCentimes, { locale })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right: Upcoming Club Sessions (5 cols) */}
        <Card className="bg-frog-paper lg:col-span-5">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b-2 border-frog-ink/15">
            <div>
              <CardTitle className="text-lg">
                {t("upcomingSessions.title")}
              </CardTitle>
              <CardDescription className="text-frog-espresso">
                {t("upcomingSessions.subtitle")}
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/events">
                {t("upcomingSessions.viewEventsCta")}
              </Link>
            </Button>
          </CardHeader>

          <CardContent className="space-y-3 pt-4">
            {upcomingEvents.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-frog-ink/30 bg-frog-cream px-5 py-10 text-center">
                <Calendar
                  className="h-7 w-7 text-frog-espresso"
                  aria-hidden="true"
                />
                <h3 className="font-display text-base font-bold text-frog-ink">
                  {t("upcomingSessions.emptyTitle")}
                </h3>
                <p className="text-xs text-frog-espresso">
                  {t("upcomingSessions.emptyBody")}
                </p>
              </div>
            ) : (
              upcomingEvents.map((ev) => {
                const title = locale === "en" ? ev.titleEn : ev.titleFr;
                const fillPct =
                  ev.capacity > 0
                    ? Math.min(
                        100,
                        Math.round((ev.confirmedCount / ev.capacity) * 100),
                      )
                    : 0;
                return (
                  <div
                    key={ev.id}
                    className="space-y-2 rounded-xl border-2 border-frog-ink bg-frog-cream p-3.5 shadow-frog-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge
                        variant={ev.status === "published" ? "lime" : "sage"}
                      >
                        {eventStatusLabel(ev.status)}
                      </Badge>
                      <span className="font-mono text-xs font-semibold text-frog-ink">
                        {ev.priceCentimes > 0
                          ? formatMad(ev.priceCentimes, { locale })
                          : tCommon("free")}
                      </span>
                    </div>
                    <p className="font-display text-base font-bold text-frog-ink">
                      {title}
                    </p>
                    <p className="font-mono text-[11px] text-frog-espresso">
                      {formatCasablancaDate(ev.startsAt, locale)} ·{" "}
                      {formatCasablancaTime(ev.startsAt, locale)}
                    </p>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between font-mono text-[11px] text-frog-espresso">
                        <span>
                          {t("upcomingSessions.seatsRatio", {
                            confirmed: ev.confirmedCount,
                            capacity: ev.capacity,
                          })}
                        </span>
                        <span>{fillPct}%</span>
                      </div>
                      <div
                        aria-hidden="true"
                        className="h-2 w-full overflow-hidden rounded-full border border-frog-ink bg-frog-paper"
                      >
                        <div
                          className="h-full bg-frog-forest"
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            <Button asChild variant="default" size="sm" className="w-full">
              <Link href="/staff/check-in">
                <TicketCheck className="h-4 w-4" aria-hidden="true" />
                <span>{t("upcomingSessions.openCheckInCta")}</span>
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
