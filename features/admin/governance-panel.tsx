"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  ShieldAlert,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  exportMemberCndpAction,
  setStaffRoleAction,
} from "@/app/actions/admin";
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
import {
  ADMIN_STAFF_ROLES,
  type AdminStaffRole,
} from "@/lib/admin/schemas";
import type {
  AdminCndpExportResult,
  AdminErrorCode,
  AdminGovernanceSnapshot,
} from "@/lib/admin/server";
import {
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
} from "@/lib/format";
import { cn } from "@/lib/utils";

interface GovernancePanelProps {
  snapshot: AdminGovernanceSnapshot;
  locale: "fr" | "en";
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function GovernancePanel({ snapshot, locale }: GovernancePanelProps) {
  const router = useRouter();
  const t = useTranslations("admin.settings");
  const tCommon = useTranslations("admin.common");

  // Staff role form state
  const [roleUserId, setRoleUserId] = useState("");
  const [roleStoreId, setRoleStoreId] = useState<string>("");
  const [roleName, setRoleName] = useState<AdminStaffRole>("barista");
  const [roleIsActive, setRoleIsActive] = useState(true);
  const [roleReason, setRoleReason] = useState("");
  const [roleFeedback, setRoleFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // CNDP export form state
  const [cndpUserId, setCndpUserId] = useState("");
  const [cndpReason, setCndpReason] = useState("");
  const [cndpFeedback, setCndpFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [cndpExport, setCndpExport] = useState<AdminCndpExportResult | null>(
    null,
  );

  const [isPending, startTransition] = useTransition();

  function mapErrorMessage(code: AdminErrorCode): string {
    if (code === "unauthorized") return tCommon("errorUnauthorized");
    if (code === "conflict") return tCommon("errorConflict");
    if (code === "business_rule") return tCommon("errorBusinessRule");
    if (code === "not_found") return tCommon("errorNotFound");
    if (code === "validation") return tCommon("errorValidation");
    return tCommon("errorUnknown");
  }

  function roleLabel(role: string): string {
    if (role === "admin") return tCommon("roleAdmin");
    if (role === "manager") return tCommon("roleManager");
    return tCommon("roleBarista");
  }

  function storeNameById(storeId: number | null): string {
    if (storeId === null) return t("staffRoles.globalStore");
    const store = snapshot.stores.find((s) => s.id === storeId);
    return store ? `${store.name} (#${store.id})` : `#${storeId}`;
  }

  function handleStaffRoleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRoleFeedback(null);

    const trimmedUserId = roleUserId.trim();
    const trimmedReason = roleReason.trim();
    if (!UUID_PATTERN.test(trimmedUserId) || trimmedReason.length < 3) {
      setRoleFeedback({
        type: "error",
        message: t("staffRoles.validationError"),
      });
      return;
    }

    const parsedStoreId =
      roleStoreId.trim().length > 0
        ? Number.parseInt(roleStoreId, 10)
        : null;

    startTransition(async () => {
      const result = await setStaffRoleAction({
        userId: trimmedUserId,
        storeId: Number.isFinite(parsedStoreId) ? parsedStoreId : null,
        role: roleName,
        isActive: roleIsActive,
        reason: trimmedReason,
      });

      if (!result.ok) {
        setRoleFeedback({
          type: "error",
          message: mapErrorMessage(result.error.code),
        });
        return;
      }

      setRoleFeedback({
        type: "success",
        message: t("staffRoles.savedSuccess"),
      });
      setRoleReason("");
      router.refresh();
    });
  }

  function handleCndpExportSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCndpFeedback(null);
    setCndpExport(null);

    const trimmedUserId = cndpUserId.trim();
    const trimmedReason = cndpReason.trim();
    if (!UUID_PATTERN.test(trimmedUserId) || trimmedReason.length < 3) {
      setCndpFeedback({
        type: "error",
        message: t("cndp.validationError"),
      });
      return;
    }

    startTransition(async () => {
      const result = await exportMemberCndpAction({
        userId: trimmedUserId,
        reason: trimmedReason,
      });

      if (!result.ok) {
        setCndpFeedback({
          type: "error",
          message: mapErrorMessage(result.error.code),
        });
        return;
      }

      setCndpExport(result.data);
      setCndpFeedback({
        type: "success",
        message: t("cndp.exportSuccess"),
      });
    });
  }

  function handleLocalJsonDownload() {
    if (!cndpExport) return;
    const jsonPayload = JSON.stringify(cndpExport, null, 2);
    const blob = new Blob([jsonPayload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeDate = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `frog-cndp-export-${safeDate}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <header className="space-y-1.5 border-b-2 border-frog-ink pb-5">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-frog-espresso">
          {t("eyebrow")}
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-frog-ink">
          {t("title")}
        </h1>
        <p className="max-w-2xl text-sm text-frog-espresso">{t("subtitle")}</p>
      </header>

      {/* Mandatory Pre-Production MFA Warning */}
      <section
        aria-label={t("mfaWarning.badge")}
        className="rounded-xl border-2 border-frog-ink bg-frog-forest p-4 text-frog-cream shadow-frog-sm sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-frog-ink bg-frog-lime text-frog-ink">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <Badge variant="lime">{t("mfaWarning.badge")}</Badge>
            <h2 className="font-display text-base font-bold text-frog-cream sm:text-lg">
              {t("mfaWarning.title")}
            </h2>
            <p className="text-sm text-frog-cream/85">{t("mfaWarning.body")}</p>
          </div>
        </div>
      </section>

      {/* Section 1: Staff Roles */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="overflow-hidden bg-frog-paper xl:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCog className="h-5 w-5 text-frog-forest" aria-hidden="true" />
              {t("staffRoles.title")}
            </CardTitle>
            <CardDescription className="text-frog-espresso">
              {t("staffRoles.subtitle")}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {snapshot.staffRoles.length === 0 ? (
              <p className="px-6 pb-6 text-sm text-frog-espresso">
                {t("staffRoles.empty")}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-y-2 border-frog-ink bg-frog-forest text-frog-cream">
                      <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider">
                        {t("staffRoles.colName")}
                      </th>
                      <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider">
                        {t("staffRoles.colRole")}
                      </th>
                      <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider">
                        {t("staffRoles.colStore")}
                      </th>
                      <th className="px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider">
                        {t("staffRoles.colStatus")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-frog-ink/20">
                    {snapshot.staffRoles.map((sr) => (
                      <tr key={sr.id} className="hover:bg-frog-sage/20">
                        <td className="px-4 py-3">
                          <p className="font-medium text-frog-ink">
                            {sr.fullName}
                          </p>
                          <p className="font-mono text-[11px] text-frog-espresso">
                            {sr.userId}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <Badge
                            variant={
                              sr.role === "admin"
                                ? "default"
                                : sr.role === "manager"
                                  ? "lime"
                                  : "sage"
                            }
                          >
                            {roleLabel(sr.role)}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-frog-espresso">
                          {storeNameById(sr.storeId)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <Badge variant={sr.isActive ? "lime" : "secondary"}>
                            {sr.isActive
                              ? tCommon("active")
                              : tCommon("inactive")}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="bg-frog-paper xl:col-span-5">
          <CardHeader>
            <CardTitle className="text-base">
              {t("staffRoles.formTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleStaffRoleSubmit} className="space-y-4">
              {roleFeedback ? (
                <div
                  role={roleFeedback.type === "error" ? "alert" : "status"}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border-2 border-frog-ink px-3.5 py-2.5 text-xs font-medium",
                    roleFeedback.type === "success"
                      ? "bg-frog-lime/40 text-frog-ink"
                      : "bg-destructive/15 text-destructive",
                  )}
                >
                  {roleFeedback.type === "success" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{roleFeedback.message}</span>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="staff-user-id">
                  {t("staffRoles.userIdLabel")}
                </Label>
                <Input
                  id="staff-user-id"
                  required
                  value={roleUserId}
                  onChange={(e) => setRoleUserId(e.target.value)}
                  placeholder={t("staffRoles.userIdPlaceholder")}
                  className="border-2 border-frog-ink bg-frog-cream font-mono text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="staff-role">{t("staffRoles.roleLabel")}</Label>
                  <select
                    id="staff-role"
                    value={roleName}
                    onChange={(e) =>
                      setRoleName(e.target.value as AdminStaffRole)
                    }
                    className="flex h-10 w-full rounded-md border-2 border-frog-ink bg-frog-cream px-3 text-sm text-frog-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
                  >
                    {ADMIN_STAFF_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {roleLabel(role)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="staff-store">
                    {t("staffRoles.storeLabel")}
                  </Label>
                  <select
                    id="staff-store"
                    value={roleStoreId}
                    onChange={(e) => setRoleStoreId(e.target.value)}
                    className="flex h-10 w-full rounded-md border-2 border-frog-ink bg-frog-cream px-3 text-sm text-frog-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
                  >
                    <option value="">{t("staffRoles.storeGlobalOption")}</option>
                    {snapshot.stores.map((store) => (
                      <option key={store.id} value={store.id}>
                        {store.name} ({store.city})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2.5 rounded-lg border-2 border-frog-ink/30 bg-frog-cream p-3">
                <Checkbox
                  id="staff-role-active"
                  checked={roleIsActive}
                  onCheckedChange={(checked) =>
                    setRoleIsActive(checked === true)
                  }
                />
                <Label htmlFor="staff-role-active" className="cursor-pointer">
                  {t("staffRoles.isActiveLabel")}
                </Label>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="staff-role-reason">
                  {t("staffRoles.reasonLabel")}
                </Label>
                <Input
                  id="staff-role-reason"
                  required
                  minLength={3}
                  value={roleReason}
                  onChange={(e) => setRoleReason(e.target.value)}
                  placeholder={t("staffRoles.reasonPlaceholder")}
                  className="border-2 border-frog-ink bg-frog-cream"
                />
              </div>

              <Button
                type="submit"
                variant="lime"
                disabled={isPending}
                className="w-full"
              >
                {isPending
                  ? t("staffRoles.submittingCta")
                  : t("staffRoles.submitCta")}
              </Button>
            </form>
          </CardContent>
        </Card>
      </section>

      {/* Section 2: Read-Only Loyalty Rules & Rewards */}
      <Card className="bg-frog-paper">
        <CardHeader>
          <CardTitle>{t("loyaltyRules.title")}</CardTitle>
          <CardDescription className="text-frog-espresso">
            {t("loyaltyRules.subtitle")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-start gap-2.5 rounded-lg border-2 border-frog-ink bg-frog-lime/25 px-4 py-3 text-xs font-medium text-frog-ink">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-frog-forest"
              aria-hidden="true"
            />
            <p>{t("loyaltyRules.draftWarning")}</p>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Rule versions */}
            <div className="space-y-3">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-frog-espresso">
                {t("loyaltyRules.rulesTitle")}
              </h3>
              {snapshot.loyaltyRuleVersions.length === 0 ? (
                <p className="text-sm text-frog-espresso">
                  {t("loyaltyRules.emptyRules")}
                </p>
              ) : (
                <ul className="space-y-3">
                  {snapshot.loyaltyRuleVersions.map((rule) => (
                    <li
                      key={rule.id}
                      className="space-y-2 rounded-lg border-2 border-frog-ink bg-frog-cream p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-display font-bold text-frog-ink">
                          {t("loyaltyRules.versionLabel", {
                            version: rule.versionNumber,
                          })}
                        </span>
                        <Badge
                          variant={
                            rule.status === "active"
                              ? "lime"
                              : rule.status === "archived"
                                ? "secondary"
                                : "sage"
                          }
                        >
                          {rule.status === "draft"
                            ? t("loyaltyRules.draftBadge")
                            : rule.status === "active"
                              ? tCommon("active")
                              : rule.status === "archived"
                                ? tCommon("archived")
                                : rule.status}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-frog-espresso">
                        <span>
                          {t("loyaltyRules.earnRateLabel", {
                            points: rule.pointsPerStep,
                            amount: formatMad(rule.spendStepCentimes, {
                              locale,
                            }),
                          })}
                        </span>
                        <span>
                          {t("loyaltyRules.carryLabel", {
                            value: rule.carryRemainder
                              ? tCommon("yes")
                              : tCommon("no"),
                          })}
                        </span>
                        <span>
                          {t("loyaltyRules.stackingLabel", {
                            value: rule.allowStacking
                              ? tCommon("yes")
                              : tCommon("no"),
                          })}
                        </span>
                        <span>
                          {rule.pointsExpiryMonths === null
                            ? t("loyaltyRules.expiryNone")
                            : t("loyaltyRules.expiryMonths", {
                                months: rule.pointsExpiryMonths,
                              })}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Rewards */}
            <div className="space-y-3">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-frog-espresso">
                {t("loyaltyRules.rewardsTitle")}
              </h3>
              {snapshot.rewards.length === 0 ? (
                <p className="text-sm text-frog-espresso">
                  {t("loyaltyRules.emptyRewards")}
                </p>
              ) : (
                <ul className="space-y-3">
                  {snapshot.rewards.map((reward) => (
                    <li
                      key={reward.id}
                      className="space-y-1.5 rounded-lg border-2 border-frog-ink bg-frog-cream p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-display font-bold text-frog-ink">
                          {locale === "en" ? reward.titleEn : reward.titleFr}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {reward.isDraft ? (
                            <Badge variant="sage">
                              {t("loyaltyRules.draftBadge")}
                            </Badge>
                          ) : null}
                          <Badge
                            variant={reward.isActive ? "lime" : "secondary"}
                          >
                            {reward.isActive
                              ? tCommon("active")
                              : tCommon("inactive")}
                          </Badge>
                        </div>
                      </div>
                      <p className="font-mono text-xs font-semibold text-frog-forest">
                        {t("loyaltyRules.rewardSummary", {
                          points: reward.pointsCost,
                          discount: formatMad(reward.discountCentimes, {
                            locale,
                          }),
                          minSpend: formatMad(reward.minEligibleSpendCentimes, {
                            locale,
                          }),
                        })}
                      </p>
                      <p className="font-mono text-[11px] text-frog-espresso">
                        {t("loyaltyRules.rewardScopes", {
                          scopes: reward.eligibleScopes.join(", "),
                        })}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Section 3: CNDP Export (Loi 09-08) */}
      <Card className="bg-frog-paper">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck
              className="h-5 w-5 text-frog-forest"
              aria-hidden="true"
            />
            {t("cndp.title")}
          </CardTitle>
          <CardDescription className="text-frog-espresso">
            {t("cndp.subtitle")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={handleCndpExportSubmit} className="max-w-2xl space-y-4">
            {cndpFeedback ? (
              <div
                role={cndpFeedback.type === "error" ? "alert" : "status"}
                className={cn(
                  "flex items-center gap-2 rounded-lg border-2 border-frog-ink px-4 py-3 text-sm font-medium",
                  cndpFeedback.type === "success"
                    ? "bg-frog-lime/40 text-frog-ink"
                    : "bg-destructive/15 text-destructive",
                )}
              >
                {cndpFeedback.type === "success" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>{cndpFeedback.message}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cndp-user-id">{t("cndp.userIdLabel")}</Label>
                <Input
                  id="cndp-user-id"
                  required
                  value={cndpUserId}
                  onChange={(e) => setCndpUserId(e.target.value)}
                  placeholder={t("cndp.userIdPlaceholder")}
                  className="border-2 border-frog-ink bg-frog-cream font-mono text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cndp-reason">{t("cndp.reasonLabel")}</Label>
                <Input
                  id="cndp-reason"
                  required
                  minLength={3}
                  value={cndpReason}
                  onChange={(e) => setCndpReason(e.target.value)}
                  placeholder={t("cndp.reasonPlaceholder")}
                  className="border-2 border-frog-ink bg-frog-cream"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="default" disabled={isPending}>
                <FileJson className="h-4 w-4" aria-hidden="true" />
                {isPending ? t("cndp.exportingCta") : t("cndp.exportCta")}
              </Button>
              {cndpExport ? (
                <Button
                  type="button"
                  variant="lime"
                  onClick={handleLocalJsonDownload}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {t("cndp.downloadCta")}
                </Button>
              ) : null}
            </div>
          </form>

          {cndpExport ? (
            <div className="space-y-3 rounded-xl border-2 border-frog-ink bg-frog-cream p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="lime">
                    {t("cndp.summaryConsents", {
                      count: cndpExport.consents.length,
                    })}
                  </Badge>
                  <Badge variant="outline">
                    {t("cndp.summarySales", { count: cndpExport.sales.length })}
                  </Badge>
                  <Badge variant="outline">
                    {t("cndp.summaryLedger", {
                      count: cndpExport.loyaltyLedger.length,
                    })}
                  </Badge>
                  <Badge variant="outline">
                    {t("cndp.summaryReservations", {
                      count: cndpExport.eventReservations.length,
                    })}
                  </Badge>
                </div>
                {cndpExport.exportedAt ? (
                  <span className="font-mono text-xs text-frog-espresso">
                    {t("cndp.exportedAtLabel", {
                      date: `${formatCasablancaDate(cndpExport.exportedAt, locale)} ${formatCasablancaTime(cndpExport.exportedAt, locale)}`,
                    })}
                  </span>
                ) : null}
              </div>

              <p className="font-mono text-[11px] text-frog-espresso">
                {t("cndp.noPiiHashNote")}
              </p>

              <pre className="max-h-80 overflow-auto rounded-lg border-2 border-frog-ink bg-frog-forest p-4 font-mono text-xs text-frog-cream">
                {JSON.stringify(cndpExport, null, 2)}
              </pre>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
