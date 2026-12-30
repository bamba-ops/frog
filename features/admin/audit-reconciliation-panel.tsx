"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  RotateCcw,
  ScrollText,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { processAdminRefundAction } from "@/app/actions/admin";
import { reconcileManualSaleAction } from "@/app/actions/staff";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AdminAuditSnapshot, AdminSaleRow } from "@/lib/admin/server";
import {
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
} from "@/lib/format";
import { parseMadInputToCentimes } from "@/lib/staff/schemas";
import { cn } from "@/lib/utils";

interface AuditReconciliationPanelProps {
  snapshot: AdminAuditSnapshot;
  locale: "fr" | "en";
}

type AuditTab = "reconciliation" | "refunds" | "auditLog";

interface RefundSuccessSummary {
  refundId: number;
  saleStatus: string;
  pointsReversed: number;
  pointsRestored: number;
  debtPointsAdded: number;
  idempotentReplay: boolean;
}

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `refund-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function AuditReconciliationPanel({
  snapshot,
  locale,
}: AuditReconciliationPanelProps) {
  const router = useRouter();
  const t = useTranslations("admin.audit");
  const tCommon = useTranslations("admin.common");

  const [activeTab, setActiveTab] = useState<AuditTab>("reconciliation");

  // Reconciliation state
  const [unreconciledSales, setUnreconciledSales] = useState<AdminSaleRow[]>(
    snapshot.unreconciledManualSales,
  );
  const [reconcileNotes, setReconcileNotes] = useState<Record<number, string>>(
    {},
  );
  const [reconcilingSaleId, setReconcilingSaleId] = useState<number | null>(
    null,
  );
  const [reconcileFeedback, setReconcileFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Refund state
  const [selectedSaleId, setSelectedSaleId] = useState<string>(
    snapshot.refundableSales[0] ? String(snapshot.refundableSales[0].id) : "",
  );
  const [refundAmountMad, setRefundAmountMad] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [externalRefundRef, setExternalRefundRef] = useState("");
  const [restoreRedeemedPoints, setRestoreRedeemedPoints] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    createIdempotencyKey(),
  );
  const [refundError, setRefundError] = useState<string | null>(null);
  const [refundResult, setRefundResult] =
    useState<RefundSuccessSummary | null>(null);

  const [isPending, startTransition] = useTransition();

  const selectedSale = useMemo(() => {
    const idNum = Number.parseInt(selectedSaleId, 10);
    return snapshot.refundableSales.find((sale) => sale.id === idNum) ?? null;
  }, [selectedSaleId, snapshot.refundableSales]);

  function mapErrorMessage(code: string): string {
    if (code === "unauthorized") return tCommon("errorUnauthorized");
    if (code === "conflict") return tCommon("errorConflict");
    if (code === "business_rule") return tCommon("errorBusinessRule");
    if (code === "not_found") return tCommon("errorNotFound");
    if (code === "validation") return tCommon("errorValidation");
    return tCommon("errorUnknown");
  }

  function saleStatusLabel(status: string): string {
    if (status === "completed") return tCommon("completed");
    if (status === "partially_refunded") return tCommon("partiallyRefunded");
    if (status === "refunded") return tCommon("refunded");
    if (status === "voided") return tCommon("voided");
    return status;
  }

  function handleReconcile(saleId: number) {
    setReconcileFeedback(null);
    setReconcilingSaleId(saleId);
    const note = reconcileNotes[saleId]?.trim() || null;

    startTransition(async () => {
      const result = await reconcileManualSaleAction({ saleId, note });
      setReconcilingSaleId(null);

      if (!result.ok) {
        setReconcileFeedback({
          type: "error",
          message: mapErrorMessage(result.error.code),
        });
        return;
      }

      setUnreconciledSales((prev) => prev.filter((sale) => sale.id !== saleId));
      setReconcileFeedback({
        type: "success",
        message: t("reconciliation.reconciledSuccess", { saleId }),
      });
      router.refresh();
    });
  }

  function handleRefundSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRefundError(null);
    setRefundResult(null);

    if (!selectedSale) {
      setRefundError(t("refunds.selectSaleError"));
      return;
    }

    const refundedCentimes = parseMadInputToCentimes(refundAmountMad);
    if (refundedCentimes === null || refundedCentimes <= 0) {
      setRefundError(t("refunds.invalidAmountError"));
      return;
    }

    const trimmedReason = refundReason.trim();
    if (trimmedReason.length < 3) {
      setRefundError(t("refunds.reasonRequiredError"));
      return;
    }

    startTransition(async () => {
      const result = await processAdminRefundAction({
        saleId: selectedSale.id,
        refundedCentimes,
        reason: trimmedReason,
        idempotencyKey,
        restoreRedeemedPoints,
        externalRefundRef: externalRefundRef.trim() || null,
      });

      if (!result.ok) {
        setRefundError(mapErrorMessage(result.error.code));
        return;
      }

      setRefundResult({
        refundId: result.data.refundId,
        saleStatus: result.data.saleStatus,
        pointsReversed: result.data.pointsReversed,
        pointsRestored: result.data.pointsRestored,
        debtPointsAdded: result.data.debtPointsAdded,
        idempotentReplay: result.data.idempotentReplay,
      });
      setRefundAmountMad("");
      setRefundReason("");
      setExternalRefundRef("");
      setRestoreRedeemedPoints(false);
      setIdempotencyKey(createIdempotencyKey());
      router.refresh();
    });
  }

  const tabs: ReadonlyArray<{
    id: AuditTab;
    label: string;
    icon: typeof FileCheck2;
  }> = [
    {
      id: "reconciliation",
      label: t("tabs.reconciliation", { count: unreconciledSales.length }),
      icon: FileCheck2,
    },
    {
      id: "refunds",
      label: t("tabs.refunds"),
      icon: RotateCcw,
    },
    {
      id: "auditLog",
      label: t("tabs.auditLog", { count: snapshot.auditEvents.length }),
      icon: ScrollText,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="rounded-2xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog sm:p-6">
        <div className="flex items-start gap-4">
          <FrogLogo variant="icon" size="md" className="mt-0.5" />
          <div className="space-y-1.5">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-frog-espresso">
              {t("eyebrow")}
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-frog-ink sm:text-3xl">
              {t("title")}
            </h1>
            <p className="max-w-2xl text-sm text-frog-espresso">
              {t("subtitle")}
            </p>
          </div>
        </div>
      </header>

      {/* Accessible Section Tabs */}
      <div
        role="tablist"
        aria-label={t("tabs.ariaLabel")}
        className="flex flex-wrap gap-2"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-md border-2 border-frog-ink px-4 py-2 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest",
                active
                  ? "bg-frog-lime text-frog-ink shadow-frog-sm"
                  : "bg-frog-paper text-frog-ink hover:bg-frog-sage/35",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Saphir Reconciliation */}
      {activeTab === "reconciliation" ? (
        <Card className="bg-frog-paper">
          <CardHeader>
            <CardTitle>{t("reconciliation.title")}</CardTitle>
            <CardDescription className="text-frog-espresso">
              {t("reconciliation.subtitle")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {reconcileFeedback ? (
              <div
                role={reconcileFeedback.type === "error" ? "alert" : "status"}
                className={cn(
                  "flex items-center gap-2 rounded-lg border-2 border-frog-ink px-4 py-3 text-sm font-medium",
                  reconcileFeedback.type === "success"
                    ? "bg-frog-lime/40 text-frog-ink"
                    : "bg-destructive/15 text-destructive",
                )}
              >
                {reconcileFeedback.type === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{reconcileFeedback.message}</span>
              </div>
            ) : null}

            {unreconciledSales.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-lg border-2 border-dashed border-frog-ink/30 py-12 text-center">
                <CheckCircle2
                  className="h-7 w-7 text-frog-forest"
                  aria-hidden="true"
                />
                <h2 className="font-display text-base font-bold text-frog-ink">
                  {t("reconciliation.emptyTitle")}
                </h2>
                <p className="text-sm text-frog-espresso">
                  {t("reconciliation.emptyBody")}
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {unreconciledSales.map((sale) => {
                  const busy = reconcilingSaleId === sale.id;
                  return (
                    <li
                      key={sale.id}
                      className="rounded-lg border-2 border-frog-ink bg-frog-cream p-4 shadow-frog-sm"
                    >
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="default">#{sale.id}</Badge>
                            <span className="font-mono text-xs font-bold text-frog-ink">
                              {t("reconciliation.receiptLabel")}:{" "}
                              {sale.externalReceiptId}
                            </span>
                            <Badge variant="lime">
                              {formatMad(sale.netPaidCentimes, { locale })}
                            </Badge>
                          </div>
                          <p className="font-mono text-xs text-frog-espresso">
                            {formatCasablancaDate(sale.createdAt, locale)} ·{" "}
                            {formatCasablancaTime(sale.createdAt, locale)} · +
                            {sale.pointsEarned} / -{sale.pointsRedeemed} pts
                          </p>
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <Input
                            aria-label={t("reconciliation.notePlaceholder")}
                            value={reconcileNotes[sale.id] ?? ""}
                            onChange={(e) =>
                              setReconcileNotes((prev) => ({
                                ...prev,
                                [sale.id]: e.target.value,
                              }))
                            }
                            placeholder={t("reconciliation.notePlaceholder")}
                            className="border-2 border-frog-ink bg-frog-paper sm:w-56"
                          />
                          <Button
                            type="button"
                            variant="lime"
                            size="sm"
                            disabled={isPending || busy}
                            onClick={() => handleReconcile(sale.id)}
                          >
                            {busy
                              ? t("reconciliation.reconciling")
                              : t("reconciliation.markReconciled")}
                          </Button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Tab 2: Manager Refund / Reversal */}
      {activeTab === "refunds" ? (
        <Card className="bg-frog-paper">
          <CardHeader>
            <CardTitle>{t("refunds.title")}</CardTitle>
            <CardDescription className="text-frog-espresso">
              {t("refunds.subtitle")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {snapshot.refundableSales.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-lg border-2 border-dashed border-frog-ink/30 py-12 text-center">
                <RotateCcw
                  className="h-7 w-7 text-frog-espresso"
                  aria-hidden="true"
                />
                <h2 className="font-display text-base font-bold text-frog-ink">
                  {t("refunds.emptyTitle")}
                </h2>
                <p className="text-sm text-frog-espresso">
                  {t("refunds.emptyBody")}
                </p>
              </div>
            ) : (
              <form onSubmit={handleRefundSubmit} className="max-w-2xl space-y-4">
                {refundError ? (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-lg border-2 border-frog-ink bg-destructive/15 px-4 py-3 text-sm font-medium text-destructive"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{refundError}</span>
                  </div>
                ) : null}

                {refundResult ? (
                  <div
                    role="status"
                    className="space-y-2 rounded-lg border-2 border-frog-ink bg-frog-lime/35 p-4 text-sm text-frog-ink"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span className="font-display font-bold">
                        {t("refunds.resultTitle")}
                      </span>
                      {refundResult.idempotentReplay ? (
                        <Badge variant="outline">
                          {t("refunds.resultReplayBadge")}
                        </Badge>
                      ) : null}
                    </div>
                    <dl className="grid grid-cols-2 gap-2 font-mono text-xs sm:grid-cols-3">
                      <div>
                        <dt className="text-frog-espresso">
                          {t("refunds.resultRefundId")}
                        </dt>
                        <dd className="font-bold">#{refundResult.refundId}</dd>
                      </div>
                      <div>
                        <dt className="text-frog-espresso">
                          {t("refunds.resultSaleStatus")}
                        </dt>
                        <dd className="font-bold">
                          {saleStatusLabel(refundResult.saleStatus)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-frog-espresso">
                          {t("refunds.resultPointsReversed")}
                        </dt>
                        <dd className="font-bold">
                          -{refundResult.pointsReversed} pts
                        </dd>
                      </div>
                      <div>
                        <dt className="text-frog-espresso">
                          {t("refunds.resultPointsRestored")}
                        </dt>
                        <dd className="font-bold">
                          +{refundResult.pointsRestored} pts
                        </dd>
                      </div>
                      <div>
                        <dt className="text-frog-espresso">
                          {t("refunds.resultDebtAdded")}
                        </dt>
                        <dd className="font-bold">
                          {refundResult.debtPointsAdded} pts
                        </dd>
                      </div>
                    </dl>
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <Label htmlFor="refund-sale-select">
                    {t("refunds.selectSaleLabel")}
                  </Label>
                  <select
                    id="refund-sale-select"
                    value={selectedSaleId}
                    onChange={(e) => {
                      setSelectedSaleId(e.target.value);
                      setIdempotencyKey(createIdempotencyKey());
                      setRefundError(null);
                    }}
                    className="flex h-10 w-full rounded-md border-2 border-frog-ink bg-frog-cream px-3 text-sm text-frog-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
                  >
                    <option value="">{t("refunds.selectSalePlaceholder")}</option>
                    {snapshot.refundableSales.map((sale) => (
                      <option key={sale.id} value={sale.id}>
                        {t("refunds.saleOption", {
                          id: sale.id,
                          receipt: sale.externalReceiptId,
                          amount: formatMad(sale.netPaidCentimes, { locale }),
                          status: saleStatusLabel(sale.status),
                        })}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="refund-amount">
                      {t("refunds.refundAmountLabel")}
                    </Label>
                    <Input
                      id="refund-amount"
                      required
                      inputMode="decimal"
                      value={refundAmountMad}
                      onChange={(e) => setRefundAmountMad(e.target.value)}
                      placeholder={t("refunds.refundAmountPlaceholder")}
                      className="border-2 border-frog-ink bg-frog-cream font-mono"
                    />
                    {selectedSale ? (
                      <p className="font-mono text-[11px] text-frog-espresso">
                        {t("refunds.refundAmountHint", {
                          maxAmount: formatMad(selectedSale.netPaidCentimes, {
                            locale,
                          }),
                        })}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="refund-external-ref">
                      {t("refunds.externalRefLabel")}
                    </Label>
                    <Input
                      id="refund-external-ref"
                      value={externalRefundRef}
                      onChange={(e) => setExternalRefundRef(e.target.value)}
                      placeholder={t("refunds.externalRefPlaceholder")}
                      className="border-2 border-frog-ink bg-frog-cream font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="refund-reason">{t("refunds.reasonLabel")}</Label>
                  <Input
                    id="refund-reason"
                    required
                    minLength={3}
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder={t("refunds.reasonPlaceholder")}
                    className="border-2 border-frog-ink bg-frog-cream"
                  />
                </div>

                <div className="space-y-1.5 rounded-lg border-2 border-frog-ink/30 bg-frog-cream p-3">
                  <div className="flex items-start gap-2.5">
                    <Checkbox
                      id="refund-restore-points"
                      checked={restoreRedeemedPoints}
                      onCheckedChange={(checked) =>
                        setRestoreRedeemedPoints(checked === true)
                      }
                      className="mt-0.5"
                    />
                    <div className="space-y-0.5">
                      <Label
                        htmlFor="refund-restore-points"
                        className="cursor-pointer font-semibold"
                      >
                        {t("refunds.restorePointsLabel")}
                      </Label>
                      <p className="text-xs text-frog-espresso">
                        {t("refunds.restorePointsHint")}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-md border border-frog-ink/25 bg-frog-cream px-3 py-2 font-mono text-[11px] text-frog-espresso">
                  {t("refunds.idempotencyLabel")}:{" "}
                  <span className="font-semibold text-frog-ink">
                    {idempotencyKey}
                  </span>
                </div>

                <Button type="submit" variant="destructive" disabled={isPending}>
                  {isPending
                    ? t("refunds.submittingRefund")
                    : t("refunds.submitRefund")}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Tab 3: Immutable Audit Log */}
      {activeTab === "auditLog" ? (
        <Card className="overflow-hidden bg-frog-paper">
          <CardHeader>
            <CardTitle>{t("auditLog.title")}</CardTitle>
            <CardDescription className="text-frog-espresso">
              {t("auditLog.subtitle")}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {snapshot.auditEvents.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-12 text-center">
                <ScrollText
                  className="h-7 w-7 text-frog-espresso"
                  aria-hidden="true"
                />
                <h2 className="font-display text-base font-bold text-frog-ink">
                  {t("auditLog.emptyTitle")}
                </h2>
                <p className="text-sm text-frog-espresso">
                  {t("auditLog.emptyBody")}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-y-2 border-frog-ink bg-frog-forest text-frog-cream">
                      <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider">
                        {t("auditLog.colTime")}
                      </th>
                      <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider">
                        {t("auditLog.colAction")}
                      </th>
                      <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider">
                        {t("auditLog.colEntity")}
                      </th>
                      <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider">
                        {t("auditLog.colActor")}
                      </th>
                      <th className="px-4 py-3 font-mono text-[11px] uppercase tracking-wider">
                        {t("auditLog.colReason")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-frog-ink/20">
                    {snapshot.auditEvents.map((ev) => (
                      <tr
                        key={ev.id}
                        className="transition-colors hover:bg-frog-sage/20"
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-frog-espresso">
                          {formatCasablancaDate(ev.createdAt, locale)} ·{" "}
                          {formatCasablancaTime(ev.createdAt, locale)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-frog-ink">
                          {ev.action}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-frog-espresso">
                          {ev.entityType} #{ev.entityId}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <Badge variant="outline">{ev.actorRole}</Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-frog-ink">
                          {ev.reason ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
