"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Gift,
  History,
  Loader2,
  QrCode,
  RotateCcw,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { getAdminMemberLedgerAction } from "@/app/actions/admin";
import { AnalogBarcode, PerforatedDivider } from "@/components/brand/analog-motifs";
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
import type {
  AdminMemberLedgerEntry,
  AdminMemberRow,
  AdminMembersDeskExtras,
  AdminMembersSnapshot,
} from "@/lib/admin/server";
import {
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
} from "@/lib/format";
import { evaluateRewardEligibility } from "@/lib/loyalty/rules";
import { cn } from "@/lib/utils";

interface AdminMembersDeskProps {
  snapshot: AdminMembersSnapshot;
  extras: AdminMembersDeskExtras;
  locale: "fr" | "en";
  initialQuery: string;
}

type MemberFilter = "all" | "active" | "held" | "debt";

function getInitials(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0);
  if (parts.length === 0) return "FR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function AdminMembersDesk({
  snapshot,
  extras,
  locale,
  initialQuery,
}: AdminMembersDeskProps) {
  const t = useTranslations("admin.members");
  const tCommon = useTranslations("admin.common");
  const tLedgerTypes = useTranslations("club.wallet.ledgerTypes");

  const { members, isAdmin } = snapshot;
  const { rewards, effectiveRule, initialLedger } = extras;

  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<MemberFilter>("all");
  const [selectedMembershipId, setSelectedMembershipId] = useState<number | null>(
    () => members[0]?.membershipId ?? null,
  );

  const [ledgerCache, setLedgerCache] = useState<
    Record<number, AdminMemberLedgerEntry[]>
  >(() => {
    const firstId = members[0]?.membershipId;
    return firstId ? { [firstId]: initialLedger } : {};
  });
  const [loadingLedgerFor, setLoadingLedgerFor] = useState<number | null>(null);
  const [ledgerError, setLedgerError] = useState<string | null>(null);
  const ledgerCacheRef = useRef(ledgerCache);
  const inFlightIdRef = useRef<number | null>(null);

  useEffect(() => {
    ledgerCacheRef.current = ledgerCache;
  }, [ledgerCache]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((member) => {
      if (filter === "active" && member.status !== "active") return false;
      if (filter === "held" && member.pointsHeld <= 0) return false;
      if (filter === "debt" && member.negativeDebtPoints <= 0) return false;

      if (!q) return true;
      return (
        member.memberCode.toLowerCase().includes(q) ||
        member.fullName.toLowerCase().includes(q) ||
        (member.maskedPhone?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [filter, members, searchQuery]);

  const selectedMember: AdminMemberRow | null = useMemo(() => {
    if (filteredMembers.length === 0) return null;
    return (
      filteredMembers.find((m) => m.membershipId === selectedMembershipId) ??
      filteredMembers[0] ??
      null
    );
  }, [filteredMembers, selectedMembershipId]);

  const activeMembershipId = selectedMember?.membershipId ?? null;

  useEffect(() => {
    if (activeMembershipId === null) {
      return;
    }
    if (ledgerCacheRef.current[activeMembershipId]) {
      return;
    }
    if (inFlightIdRef.current === activeMembershipId) {
      return;
    }

    let cancelled = false;
    inFlightIdRef.current = activeMembershipId;

    const loadTimer = setTimeout(() => {
      if (cancelled) {
        return;
      }
      setLedgerError(null);
      setLoadingLedgerFor(activeMembershipId);

      void getAdminMemberLedgerAction({ membershipId: activeMembershipId })
        .then((result) => {
          if (cancelled) {
            return;
          }
          if (!result.ok) {
            setLedgerError(t("ledger.loadError"));
            return;
          }
          setLedgerCache((prev) => ({
            ...prev,
            [activeMembershipId]: result.data,
          }));
        })
        .catch(() => {
          if (!cancelled) {
            setLedgerError(t("ledger.loadError"));
          }
        })
        .finally(() => {
          if (inFlightIdRef.current === activeMembershipId) {
            inFlightIdRef.current = null;
          }
          if (!cancelled) {
            setLoadingLedgerFor((current) =>
              current === activeMembershipId ? null : current,
            );
          }
        });
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(loadTimer);
      if (inFlightIdRef.current === activeMembershipId) {
        inFlightIdRef.current = null;
      }
    };
  }, [activeMembershipId, t]);

  function handleSelectMember(member: AdminMemberRow) {
    setSelectedMembershipId(member.membershipId);
    setLedgerError(null);
  }

  function ledgerTypeLabel(entryType: string): string {
    switch (entryType) {
      case "earn":
        return tLedgerTypes("earn");
      case "redeem":
        return tLedgerTypes("redeem");
      case "refund_reversal":
        return tLedgerTypes("refundReversal");
      case "redemption_restore":
        return tLedgerTypes("redemptionRestore");
      case "bonus":
        return tLedgerTypes("bonus");
      case "expiry":
        return tLedgerTypes("expiry");
      case "admin_adjustment":
        return tLedgerTypes("adminAdjustment");
      default:
        return tLedgerTypes("unknown");
    }
  }

  const activeLedger = selectedMember
    ? (ledgerCache[selectedMember.membershipId] ?? [])
    : [];
  const isLedgerLoading =
    selectedMember !== null && loadingLedgerFor === selectedMember.membershipId;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Stitch v2.1 Header Card */}
      <section
        aria-label={t("titleDesk")}
        className="rounded-2xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog sm:p-6"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <FrogLogo variant="icon" size="md" className="mt-0.5" />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-frog-espresso">
                  {t("eyebrowDesk")}
                </span>
                <Badge variant="lime">
                  {t("count", { count: members.length })}
                </Badge>
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-frog-ink sm:text-3xl">
                {t("titleDesk")}
              </h1>
              <p className="max-w-2xl text-xs text-frog-espresso sm:text-sm">
                {t("privacyNotice")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/audit">
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>{t("dossier.refundCta")}</span>
              </Link>
            </Button>
            <Button asChild variant="lime" size="sm">
              <Link href="/staff/scan">
                <QrCode className="h-4 w-4" aria-hidden="true" />
                <span>{t("dossier.scanCta")}</span>
              </Link>
            </Button>
          </div>
        </div>

        {members.length >= 200 ? (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-frog-ink/30 bg-frog-cream px-2.5 py-1 font-mono text-[11px] text-frog-espresso">
            <ShieldCheck className="h-3.5 w-3.5 text-frog-forest" aria-hidden="true" />
            {t("directoryCapNotice")}
          </p>
        ) : null}
      </section>

      {/* Search & Operational Filters (D009: zero fabricated tier pills) */}
      <section
        aria-label={t("filters.ariaLabel")}
        className="flex flex-col gap-3 rounded-xl border-2 border-frog-ink bg-frog-paper p-3.5 shadow-frog-sm lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="relative flex-1 lg:max-w-md">
          <label htmlFor="admin-members-search" className="sr-only">
            {t("searchLabel")}
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-frog-espresso"
            aria-hidden="true"
          />
          <Input
            id="admin-members-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchLabel")}
            className="h-10 border-2 border-frog-ink bg-frog-cream pl-9 font-mono text-xs"
          />
        </div>

        <div
          role="group"
          aria-label={t("filters.ariaLabel")}
          className="flex flex-wrap items-center gap-2"
        >
          {(
            [
              {
                id: "all",
                label: t("filters.all", { count: members.length }),
              },
              { id: "active", label: t("filters.active") },
              { id: "held", label: t("filters.heldPoints") },
              { id: "debt", label: t("filters.negativeDebt") },
            ] as const
          ).map((pill) => {
            const active = filter === pill.id;
            return (
              <Button
                key={pill.id}
                type="button"
                size="sm"
                variant={active ? "default" : "outline"}
                aria-pressed={active}
                onClick={() => setFilter(pill.id)}
                className="min-h-10"
              >
                {pill.label}
              </Button>
            );
          })}
        </div>
      </section>

      {filteredMembers.length === 0 ? (
        <Card className="bg-frog-paper">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-frog-ink bg-frog-sage/45">
              <Users className="h-6 w-6 text-frog-ink" aria-hidden="true" />
            </div>
            <h2 className="font-display text-lg font-bold text-frog-ink">
              {t("empty.title")}
            </h2>
            <p className="max-w-md text-sm text-frog-espresso">
              {t("empty.body")}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Member Queue (5 cols) */}
          <section
            aria-label={t("queueTitle")}
            className="space-y-3 lg:col-span-5"
          >
            <div className="flex items-center justify-between px-1">
              <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-frog-espresso">
                {t("queueTitle")} ({filteredMembers.length})
              </h2>
            </div>

            <div className="space-y-3 lg:max-h-[760px] lg:overflow-y-auto lg:pr-1">
              {filteredMembers.map((member) => {
                const isSelected =
                  selectedMember?.membershipId === member.membershipId;
                return (
                  <button
                    key={member.membershipId}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectMember(member)}
                    className={cn(
                      "w-full rounded-xl border-2 border-frog-ink p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest",
                      isSelected
                        ? "bg-frog-paper shadow-frog ring-2 ring-frog-lime"
                        : "bg-frog-paper/90 shadow-frog-sm hover:-translate-y-0.5 hover:bg-frog-paper",
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate font-display text-base font-bold text-frog-ink">
                            {member.fullName}
                          </span>
                          {isSelected ? (
                            <Badge variant="lime" className="text-[10px]">
                              {t("activeFocusBadge")}
                            </Badge>
                          ) : null}
                        </div>
                        <p className="font-mono text-xs font-semibold text-frog-forest">
                          ID: {member.memberCode}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="font-display text-xl font-bold tabular-nums text-frog-ink">
                          {member.pointsAvailable}
                        </p>
                        <p className="font-mono text-[10px] font-semibold uppercase text-frog-espresso">
                          PTS
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-frog-ink/15 pt-2.5 font-mono text-[11px] text-frog-espresso">
                      <span>
                        {formatCasablancaDate(member.joinedAt, locale)}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {member.pointsHeld > 0 ? (
                          <Badge variant="sage" className="text-[10px]">
                            {t("queueHeldBadge", { count: member.pointsHeld })}
                          </Badge>
                        ) : null}
                        {member.negativeDebtPoints > 0 ? (
                          <Badge variant="destructive" className="text-[10px]">
                            {t("queueDebtBadge", {
                              count: member.negativeDebtPoints,
                            })}
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right Column: Selected Member Dossier + Simulator + Audit Ledger (7 cols) */}
          <section
            aria-label={selectedMember?.fullName ?? t("dossier.noSelection")}
            className="space-y-6 lg:col-span-7"
          >
            {!selectedMember ? (
              <Card className="bg-frog-paper">
                <CardContent className="py-12 text-center text-sm text-frog-espresso">
                  {t("dossier.noSelection")}
                </CardContent>
              </Card>
            ) : (
              <>
                {/* Dossier Hero + 4 KPI Blocks */}
                <Card className="overflow-hidden border-2 border-frog-ink bg-frog-paper shadow-frog">
                  <CardHeader className="space-y-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex items-start gap-3.5">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-frog-ink bg-frog-forest font-display text-base font-bold text-frog-lime shadow-frog-sm">
                          {getInitials(selectedMember.fullName)}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-display text-2xl font-bold text-frog-ink">
                              {selectedMember.fullName}
                            </h2>
                            <Badge variant="outline">
                              {selectedMember.memberCode}
                            </Badge>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-frog-espresso">
                            <Badge
                              variant={
                                selectedMember.status === "active"
                                  ? "lime"
                                  : "secondary"
                              }
                            >
                              {selectedMember.status === "active"
                                ? tCommon("active")
                                : selectedMember.status}
                            </Badge>
                            <span>
                              {t("dossier.maskedPhoneLabel")}:{" "}
                              <strong className="text-frog-ink">
                                {selectedMember.maskedPhone ?? "—"}
                              </strong>
                            </span>
                            <span>
                              · {t("dossier.joinedLabel")}{" "}
                              {formatCasablancaDate(
                                selectedMember.joinedAt,
                                locale,
                              )}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-lg border-2 border-frog-ink bg-frog-forest px-3 py-2 text-right text-frog-cream">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-frog-lime">
                          {selectedMember.tierLabel}
                        </p>
                        <p className="font-mono text-[10px] text-frog-sage">
                          {t("dossier.tierDraftNote")}
                        </p>
                      </div>
                    </div>

                    {/* 4 KPI Blocks (1st Electric Lime matching Mockup #1) */}
                    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                      <div className="rounded-xl border-2 border-frog-ink bg-frog-lime p-3.5 shadow-frog-sm">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-frog-ink">
                          {t("kpis.currentPoints")}
                        </p>
                        <p className="mt-1 font-display text-3xl font-bold tabular-nums text-frog-ink">
                          {selectedMember.pointsAvailable}
                        </p>
                        <p className="mt-1 font-mono text-[10px] font-semibold text-frog-ink/80">
                          {t("kpis.rateNote", {
                            points: effectiveRule.pointsPerStep,
                            amount: formatMad(effectiveRule.spendStepCentimes, {
                              locale,
                            }),
                          })}
                        </p>
                      </div>

                      <div className="rounded-xl border-2 border-frog-ink bg-frog-cream p-3.5 shadow-frog-sm">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-frog-espresso">
                          {t("kpis.pointsHeld")}
                        </p>
                        <p className="mt-1 font-display text-2xl font-bold tabular-nums text-frog-ink">
                          {selectedMember.pointsHeld}
                        </p>
                        <p className="mt-1 font-mono text-[10px] text-frog-espresso">
                          {t("kpis.heldSub")}
                        </p>
                      </div>

                      <div className="rounded-xl border-2 border-frog-ink bg-frog-cream p-3.5 shadow-frog-sm">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-frog-espresso">
                          {t("kpis.spendCarry")}
                        </p>
                        <p className="mt-1 font-display text-xl font-bold tabular-nums text-frog-ink sm:text-2xl">
                          {formatMad(selectedMember.spendCarryCentimes, {
                            locale,
                          })}
                        </p>
                        <p
                          className={cn(
                            "mt-1 font-mono text-[10px] font-semibold",
                            selectedMember.negativeDebtPoints > 0
                              ? "text-destructive"
                              : "text-frog-espresso",
                          )}
                        >
                          {t("kpis.negativeDebt", {
                            points: selectedMember.negativeDebtPoints,
                          })}
                        </p>
                      </div>

                      <div className="rounded-xl border-2 border-frog-ink bg-frog-cream p-3.5 shadow-frog-sm">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-frog-espresso">
                          {t("kpis.lifetimeEarned")}
                        </p>
                        <p className="mt-1 font-display text-2xl font-bold tabular-nums text-frog-forest">
                          {selectedMember.lifetimePointsEarned}
                        </p>
                        <p className="mt-1 font-mono text-[10px] text-frog-espresso">
                          PTS
                        </p>
                      </div>
                    </div>

                    {/* Action Links Row */}
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <Button asChild variant="default" size="sm">
                        <Link href="/staff/scan">
                          <QrCode className="h-4 w-4" aria-hidden="true" />
                          <span>{t("dossier.scanCta")}</span>
                        </Link>
                      </Button>
                      <Button asChild variant="outline" size="sm">
                        <Link href="/admin/audit">
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          <span>{t("dossier.refundCta")}</span>
                        </Link>
                      </Button>
                      {isAdmin ? (
                        <Button asChild variant="outline" size="sm">
                          <Link href="/admin/settings">
                            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                            <span>{t("dossier.cndpCta")}</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </Button>
                      ) : null}
                    </div>
                  </CardHeader>
                </Card>

                {/* Live Redemption Simulator (Read-Only, using evaluateRewardEligibility) */}
                <Card className="bg-frog-paper">
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="flex items-center gap-2 text-lg">
                        <Gift
                          className="h-4 w-4 text-frog-forest"
                          aria-hidden="true"
                        />
                        {t("simulator.title")}
                      </CardTitle>
                      {effectiveRule.status === "draft" ? (
                        <Badge variant="sage">
                          {t("simulator.draftBadge")}
                        </Badge>
                      ) : null}
                    </div>
                    <CardDescription className="text-frog-espresso">
                      {t("simulator.subtitle")}
                    </CardDescription>
                  </CardHeader>

                  <CardContent>
                    {rewards.length === 0 ? (
                      <p className="text-sm text-frog-espresso">
                        {t("simulator.empty")}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        {rewards.map((reward) => {
                          const hasCafe =
                            reward.eligibleScopes.includes("drink") ||
                            reward.eligibleScopes.includes("food");
                          const hasMerch =
                            reward.eligibleScopes.includes("merch");

                          const evaluation = evaluateRewardEligibility({
                            reward,
                            pointsAvailable: selectedMember.pointsAvailable,
                            eligibleCafeCentimes: hasCafe
                              ? reward.minEligibleSpendCentimes
                              : 0,
                            eligibleMerchCentimes: hasMerch
                              ? reward.minEligibleSpendCentimes
                              : 0,
                            activeHoldCount: 0,
                            rule: effectiveRule,
                          });

                          return (
                            <div
                              key={reward.id}
                              className={cn(
                                "flex flex-col justify-between gap-3 rounded-xl border-2 border-frog-ink p-3.5 shadow-frog-sm",
                                evaluation.eligible
                                  ? "bg-frog-cream"
                                  : "bg-frog-paper/70",
                              )}
                            >
                              <div className="space-y-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <Badge
                                    variant={
                                      evaluation.eligible ? "lime" : "outline"
                                    }
                                  >
                                    -{reward.pointsCost} PTS
                                  </Badge>
                                  {reward.isDraft ? (
                                    <Badge variant="sage" className="text-[10px]">
                                      {t("simulator.draftBadge")}
                                    </Badge>
                                  ) : null}
                                </div>
                                <p className="font-display text-sm font-bold text-frog-ink">
                                  {locale === "en"
                                    ? reward.titleEn
                                    : reward.titleFr}
                                </p>
                                <p className="font-mono text-[11px] text-frog-espresso">
                                  {t("simulator.minSpend", {
                                    amount: formatMad(
                                      reward.minEligibleSpendCentimes,
                                      { locale },
                                    ),
                                  })}
                                </p>
                              </div>

                              <div className="border-t border-frog-ink/15 pt-2">
                                <Badge
                                  variant={
                                    evaluation.eligible ? "default" : "secondary"
                                  }
                                  className="w-full justify-center"
                                >
                                  {evaluation.eligible
                                    ? t("simulator.eligible")
                                    : t("simulator.needsPoints", {
                                        points: evaluation.pointsShortfall,
                                      })}
                                </Badge>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Transaction Audit Ledger */}
                <Card className="overflow-hidden border-2 border-frog-ink bg-frog-paper shadow-frog">
                  <CardHeader className="border-b-2 border-frog-ink/15">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="flex items-center gap-2 text-lg">
                        <History
                          className="h-4 w-4 text-frog-forest"
                          aria-hidden="true"
                        />
                        {t("ledger.title")}
                      </CardTitle>
                      <Badge variant="outline">
                        {selectedMember.memberCode}
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="p-0">
                    {isLedgerLoading ? (
                      <div className="flex items-center justify-center gap-2 px-6 py-10 font-mono text-xs text-frog-espresso">
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                        <span>{t("ledger.loading")}</span>
                      </div>
                    ) : ledgerError ? (
                      <div
                        role="alert"
                        className="m-4 flex items-center gap-2 rounded-lg border-2 border-frog-ink bg-destructive/10 px-4 py-3 text-sm text-destructive"
                      >
                        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{ledgerError}</span>
                      </div>
                    ) : activeLedger.length === 0 ? (
                      <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
                        <History
                          className="h-6 w-6 text-frog-espresso"
                          aria-hidden="true"
                        />
                        <h3 className="font-display text-base font-bold text-frog-ink">
                          {t("ledger.emptyTitle")}
                        </h3>
                        <p className="max-w-sm text-xs text-frog-espresso">
                          {t("ledger.emptyBody")}
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                          <thead>
                            <tr className="border-b-2 border-frog-ink bg-frog-forest text-frog-cream">
                              <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider">
                                {t("ledger.colTime")}
                              </th>
                              <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider">
                                {t("ledger.colAction")}
                              </th>
                              <th className="px-4 py-2.5 text-right font-mono text-[11px] uppercase tracking-wider">
                                {t("ledger.colDelta")}
                              </th>
                              <th className="px-4 py-2.5 text-right font-mono text-[11px] uppercase tracking-wider">
                                {t("ledger.colBalance")}
                              </th>
                              <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider">
                                {t("ledger.colReason")}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-frog-ink/15">
                            {activeLedger.map((entry) => (
                              <tr
                                key={entry.id}
                                className="transition-colors hover:bg-frog-sage/20"
                              >
                                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs tabular-nums text-frog-espresso">
                                  {formatCasablancaDate(
                                    entry.createdAt,
                                    locale,
                                  )}{" "}
                                  ·{" "}
                                  {formatCasablancaTime(
                                    entry.createdAt,
                                    locale,
                                  )}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3">
                                  <Badge
                                    variant={
                                      entry.pointsDelta >= 0 ? "default" : "lime"
                                    }
                                  >
                                    {ledgerTypeLabel(entry.entryType)}
                                  </Badge>
                                </td>
                                <td
                                  className={cn(
                                    "whitespace-nowrap px-4 py-3 text-right font-mono text-xs font-bold tabular-nums",
                                    entry.pointsDelta >= 0
                                      ? "text-frog-forest"
                                      : "text-destructive",
                                  )}
                                >
                                  {entry.pointsDelta >= 0
                                    ? `+${entry.pointsDelta}`
                                    : entry.pointsDelta}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-frog-ink">
                                  {entry.balanceAfter}
                                </td>
                                <td className="px-4 py-3 text-xs text-frog-espresso">
                                  {entry.reason}
                                  {entry.saleId ? ` (#${entry.saleId})` : ""}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    <PerforatedDivider notchClassName="bg-frog-cream" />
                    <div className="px-6 pb-4">
                      <AnalogBarcode
                        code={selectedMember.memberCode}
                        subCaption={t("ledger.barcodeCaption")}
                        barHeightClassName="h-7"
                      />
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
