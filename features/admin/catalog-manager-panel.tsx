"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Coffee,
  Edit3,
  Plus,
  RefreshCw,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  setCatalogItemAvailabilityAction,
  upsertCatalogItemAction,
} from "@/app/actions/catalog";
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
import type {
  AdminCatalogErrorCode,
  AdminCatalogItem,
  AdminCatalogSnapshot,
  CatalogItemStatus,
  CatalogScope,
} from "@/lib/catalog/admin";
import { formatMad } from "@/lib/format";
import { parseMadInputToCentimes } from "@/lib/staff/schemas";
import { cn } from "@/lib/utils";

const CATALOG_SCOPES: readonly CatalogScope[] = ["drink", "food", "merch"];
const CATALOG_ITEM_STATUSES: readonly CatalogItemStatus[] = [
  "draft",
  "published",
  "archived",
];

interface CatalogManagerPanelProps {
  snapshot: AdminCatalogSnapshot;
  locale: "fr" | "en";
}

interface ItemFormState {
  id: number | null;
  categoryId: number;
  scope: CatalogScope;
  slug: string;
  nameFr: string;
  nameEn: string;
  descriptionFr: string;
  descriptionEn: string;
  priceMad: string;
  status: CatalogItemStatus;
  sortOrder: string;
  isAvailable: boolean;
  isRewardEligible: boolean;
  isHouseSignature: boolean;
  tags: string[];
  reason: string;
}

function centimesToMadInput(centimes: number | null): string {
  if (centimes === null) return "";
  if (centimes % 100 === 0) return String(centimes / 100);
  return (centimes / 100).toFixed(2);
}

function createEmptyForm(
  categories: AdminCatalogSnapshot["categories"],
): ItemFormState {
  const firstCategory = categories[0];
  return {
    id: null,
    categoryId: firstCategory?.id ?? 1,
    scope: firstCategory?.scope ?? "drink",
    slug: "",
    nameFr: "",
    nameEn: "",
    descriptionFr: "",
    descriptionEn: "",
    priceMad: "",
    status: "draft",
    sortOrder: "0",
    isAvailable: true,
    isRewardEligible: true,
    isHouseSignature: false,
    tags: [],
    reason: "",
  };
}

export function CatalogManagerPanel({
  snapshot,
  locale,
}: CatalogManagerPanelProps) {
  const router = useRouter();
  const t = useTranslations("admin.catalog");
  const tCommon = useTranslations("admin.common");
  const tOverview = useTranslations("admin.overview");

  const [items, setItems] = useState<AdminCatalogItem[]>(snapshot.items);
  const [scopeFilter, setScopeFilter] = useState<"all" | CatalogScope>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | CatalogItemStatus>(
    "all",
  );
  const [availabilityReason, setAvailabilityReason] = useState("");
  const [form, setForm] = useState<ItemFormState>(() =>
    createEmptyForm(snapshot.categories),
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();
  const [togglingItemId, setTogglingItemId] = useState<number | null>(null);

  const categoryById = useMemo(() => {
    const map = new Map<number, AdminCatalogSnapshot["categories"][number]>();
    for (const cat of snapshot.categories) {
      map.set(cat.id, cat);
    }
    return map;
  }, [snapshot.categories]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (scopeFilter !== "all" && item.scope !== scopeFilter) return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      return true;
    });
  }, [items, scopeFilter, statusFilter]);

  function mapErrorMessage(code: AdminCatalogErrorCode): string {
    if (code === "unauthorized") return tCommon("errorUnauthorized");
    if (code === "conflict") return tCommon("errorConflict");
    if (code === "business_rule") return t("form.d006ClientError");
    if (code === "not_found") return tCommon("errorNotFound");
    if (code === "validation") return tCommon("errorValidation");
    return tCommon("errorUnknown");
  }

  function handleEditItem(item: AdminCatalogItem) {
    setFeedback(null);
    setForm({
      id: item.id,
      categoryId: item.categoryId,
      scope: item.scope,
      slug: item.slug,
      nameFr: item.nameFr,
      nameEn: item.nameEn,
      descriptionFr: item.descriptionFr ?? "",
      descriptionEn: item.descriptionEn ?? "",
      priceMad: centimesToMadInput(item.priceCentimes),
      status: item.status,
      sortOrder: String(item.sortOrder),
      isAvailable: item.isAvailable,
      isRewardEligible: item.isRewardEligible,
      isHouseSignature: item.isHouseSignature,
      tags: [...item.tags],
      reason: "",
    });
  }

  function handleResetForm() {
    setFeedback(null);
    setForm(createEmptyForm(snapshot.categories));
  }

  function handleToggleAvailability(item: AdminCatalogItem) {
    setFeedback(null);
    const trimmedReason = availabilityReason.trim();
    const effectiveReason =
      trimmedReason.length >= 3
        ? trimmedReason
        : `Admin availability toggle (${item.slug})`;

    setTogglingItemId(item.id);
    startTransition(async () => {
      const result = await setCatalogItemAvailabilityAction({
        itemId: item.id,
        isAvailable: !item.isAvailable,
        reason: effectiveReason,
      });

      setTogglingItemId(null);

      if (!result.ok) {
        setFeedback({
          type: "error",
          message: mapErrorMessage(result.error.code),
        });
        return;
      }

      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? { ...row, isAvailable: result.data.isAvailable }
            : row,
        ),
      );
      setFeedback({ type: "success", message: t("availabilityUpdated") });
      router.refresh();
    });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    const trimmedReason = form.reason.trim();
    if (trimmedReason.length < 3) {
      setFeedback({ type: "error", message: t("form.reasonRequiredError") });
      return;
    }

    let priceCentimes: number | null = null;
    const trimmedPrice = form.priceMad.trim();
    if (trimmedPrice.length > 0) {
      const parsed = parseMadInputToCentimes(trimmedPrice);
      if (parsed === null || parsed <= 0) {
        setFeedback({ type: "error", message: t("form.invalidPriceError") });
        return;
      }
      priceCentimes = parsed;
    }

    if (
      form.status === "published" &&
      (priceCentimes === null || priceCentimes <= 0)
    ) {
      setFeedback({ type: "error", message: t("form.d006ClientError") });
      return;
    }

    const parsedSort = Number.parseInt(form.sortOrder, 10);
    const sortOrder = Number.isFinite(parsedSort) ? parsedSort : 0;

    startTransition(async () => {
      const result = await upsertCatalogItemAction({
        id: form.id,
        categoryId: form.categoryId,
        scope: form.scope,
        slug: form.slug.trim(),
        nameFr: form.nameFr.trim(),
        nameEn: form.nameEn.trim(),
        descriptionFr: form.descriptionFr.trim() || null,
        descriptionEn: form.descriptionEn.trim() || null,
        priceCentimes,
        status: form.status,
        isAvailable: form.isAvailable,
        isRewardEligible: form.isRewardEligible,
        isHouseSignature: form.isHouseSignature,
        tags: form.tags,
        sortOrder,
        reason: trimmedReason,
      });

      if (!result.ok) {
        setFeedback({
          type: "error",
          message: mapErrorMessage(result.error.code),
        });
        return;
      }

      const saved = result.data;
      setItems((prev) => {
        const exists = prev.some((row) => row.id === saved.id);
        if (exists) {
          return prev.map((row) => (row.id === saved.id ? saved : row));
        }
        return [saved, ...prev];
      });
      setForm((prev) => ({ ...prev, id: saved.id, reason: "" }));
      setFeedback({ type: "success", message: t("form.savedSuccess") });
      router.refresh();
    });
  }

  function statusLabel(status: CatalogItemStatus) {
    if (status === "published") return tCommon("published");
    if (status === "archived") return tCommon("archived");
    return tCommon("draft");
  }

  function scopeLabel(scope: CatalogScope) {
    if (scope === "drink") return t("filters.scopeDrink");
    if (scope === "food") return t("filters.scopeFood");
    return t("filters.scopeMerch");
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="rounded-2xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <FrogLogo variant="icon" size="md" className="mt-0.5" />
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-frog-espresso">
                  {t("eyebrow")}
                </p>
                <Badge variant="espresso">
                  {tOverview("quickLinks.adminOnlyBadge")}
                </Badge>
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-frog-ink sm:text-3xl">
                {t("title")}
              </h1>
              <p className="max-w-2xl text-sm text-frog-espresso">
                {t("subtitle")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">
              {t("categoriesCount", { count: snapshot.categories.length })}
            </Badge>
            <Badge variant="lime">
              {t("itemsCount", { count: items.length })}
            </Badge>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleResetForm}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("newItemCta")}
            </Button>
          </div>
        </div>
      </header>

      {/* D006 Guard Banner */}
      <div className="flex items-start gap-2.5 rounded-lg border-2 border-frog-ink bg-frog-lime/25 px-4 py-3 text-xs font-medium text-frog-ink shadow-frog-sm">
        <AlertTriangle
          className="mt-0.5 h-4 w-4 shrink-0 text-frog-forest"
          aria-hidden="true"
        />
        <p>{t("d006Notice")}</p>
      </div>

      {/* Feedback Banner */}
      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={cn(
            "flex items-center gap-2.5 rounded-lg border-2 border-frog-ink px-4 py-3 text-sm font-medium shadow-frog-sm",
            feedback.type === "success"
              ? "bg-frog-lime/40 text-frog-ink"
              : "bg-destructive/15 text-destructive",
          )}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Categories + Item List */}
        <div className="space-y-6 xl:col-span-7">
          {/* Categories strip */}
          <Card className="bg-frog-paper">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{t("categoriesTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              {snapshot.categories.length === 0 ? (
                <p className="text-sm text-frog-espresso">
                  {t("categoriesEmpty")}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {snapshot.categories.map((cat) => (
                    <Badge key={cat.id} variant="outline" className="py-1">
                      <span>{locale === "en" ? cat.nameEn : cat.nameFr}</span>
                      <span className="text-frog-espresso">
                        ({scopeLabel(cat.scope)})
                      </span>
                    </Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Filters + Availability Reason */}
          <Card className="bg-frog-paper">
            <CardHeader className="space-y-3 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">{t("itemsTitle")}</CardTitle>
                <span className="font-mono text-xs text-frog-espresso">
                  {filteredItems.length} / {items.length}
                </span>
              </div>

              <div className="flex flex-wrap gap-2" role="group" aria-label={t("filters.allScopes")}>
                {(["all", ...CATALOG_SCOPES] as const).map((scope) => (
                  <Button
                    key={scope}
                    type="button"
                    size="sm"
                    variant={scopeFilter === scope ? "lime" : "outline"}
                    aria-pressed={scopeFilter === scope}
                    onClick={() => setScopeFilter(scope)}
                  >
                    {scope === "all"
                      ? t("filters.allScopes")
                      : scopeLabel(scope)}
                  </Button>
                ))}
              </div>

              <div className="flex flex-wrap gap-2" role="group" aria-label={t("filters.allStatuses")}>
                {(["all", ...CATALOG_ITEM_STATUSES] as const).map((status) => (
                  <Button
                    key={status}
                    type="button"
                    size="sm"
                    variant={statusFilter === status ? "default" : "secondary"}
                    aria-pressed={statusFilter === status}
                    onClick={() => setStatusFilter(status)}
                  >
                    {status === "all"
                      ? t("filters.allStatuses")
                      : statusLabel(status)}
                  </Button>
                ))}
              </div>

              <div className="space-y-1 pt-1">
                <Label
                  htmlFor="catalog-availability-reason"
                  className="font-mono text-[11px] uppercase tracking-wider text-frog-espresso"
                >
                  {t("availabilityReasonLabel")}
                </Label>
                <Input
                  id="catalog-availability-reason"
                  value={availabilityReason}
                  onChange={(e) => setAvailabilityReason(e.target.value)}
                  placeholder={t("availabilityReasonPlaceholder")}
                  className="border-2 border-frog-ink bg-frog-cream"
                />
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              {filteredItems.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-lg border-2 border-dashed border-frog-ink/30 py-10 text-center">
                  <Coffee className="h-6 w-6 text-frog-espresso" aria-hidden="true" />
                  <p className="text-sm text-frog-espresso">{t("itemsEmpty")}</p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {filteredItems.map((item) => {
                    const cat = categoryById.get(item.categoryId);
                    const catName = cat
                      ? locale === "en"
                        ? cat.nameEn
                        : cat.nameFr
                      : `#${item.categoryId}`;
                    const itemName = locale === "en" ? item.nameEn : item.nameFr;
                    const isToggling = togglingItemId === item.id;

                    return (
                      <li
                        key={item.id}
                        className="rounded-lg border-2 border-frog-ink bg-frog-cream p-3.5 shadow-frog-sm"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-display font-bold text-frog-ink">
                                {itemName}
                              </span>
                              <Badge
                                variant={
                                  item.status === "published"
                                    ? "lime"
                                    : item.status === "archived"
                                      ? "secondary"
                                      : "sage"
                                }
                              >
                                {statusLabel(item.status)}
                              </Badge>
                              {item.priceCentimes !== null ? (
                                <Badge variant="outline">
                                  {formatMad(item.priceCentimes, { locale })}
                                </Badge>
                              ) : (
                                <Badge variant="destructive">
                                  {t("unpricedBadge")}
                                </Badge>
                              )}
                            </div>
                            <p className="font-mono text-[11px] text-frog-espresso">
                              {catName} · {item.slug}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant={item.isAvailable ? "outline" : "destructive"}
                              disabled={isPending || isToggling}
                              onClick={() => handleToggleAvailability(item)}
                            >
                              <RefreshCw
                                className={cn(
                                  "h-3.5 w-3.5",
                                  isToggling && "animate-spin",
                                )}
                                aria-hidden="true"
                              />
                              {item.isAvailable
                                ? t("available")
                                : t("unavailable")}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => handleEditItem(item)}
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                              {tCommon("edit")}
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
        </div>

        {/* Right: Create / Edit Item Form */}
        <div className="xl:col-span-5">
          <Card className="sticky top-20 bg-frog-paper">
            <CardHeader>
              <CardTitle className="text-lg">
                {form.id
                  ? t("form.editTitle", {
                      name: locale === "en" ? form.nameEn : form.nameFr,
                    })
                  : t("form.createTitle")}
              </CardTitle>
              <CardDescription className="text-frog-espresso">
                {t("form.priceMadHint")}
              </CardDescription>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="item-category">{t("form.categoryLabel")}</Label>
                    <select
                      id="item-category"
                      value={form.categoryId}
                      onChange={(e) => {
                        const nextCatId = Number.parseInt(e.target.value, 10);
                        const cat = categoryById.get(nextCatId);
                        setForm((prev) => ({
                          ...prev,
                          categoryId: nextCatId,
                          scope: cat?.scope ?? prev.scope,
                        }));
                      }}
                      className="flex h-10 w-full rounded-md border-2 border-frog-ink bg-frog-cream px-3 text-sm text-frog-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
                    >
                      {snapshot.categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {locale === "en" ? cat.nameEn : cat.nameFr}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="item-scope">{t("form.scopeLabel")}</Label>
                    <select
                      id="item-scope"
                      value={form.scope}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          scope: e.target.value as CatalogScope,
                        }))
                      }
                      className="flex h-10 w-full rounded-md border-2 border-frog-ink bg-frog-cream px-3 text-sm text-frog-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
                    >
                      {CATALOG_SCOPES.map((scope) => (
                        <option key={scope} value={scope}>
                          {scopeLabel(scope)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="item-slug">{t("form.slugLabel")}</Label>
                  <Input
                    id="item-slug"
                    required
                    value={form.slug}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, slug: e.target.value }))
                    }
                    placeholder={t("form.slugPlaceholder")}
                    className="border-2 border-frog-ink bg-frog-cream font-mono text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="item-name-fr">{t("form.nameFrLabel")}</Label>
                    <Input
                      id="item-name-fr"
                      required
                      value={form.nameFr}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, nameFr: e.target.value }))
                      }
                      className="border-2 border-frog-ink bg-frog-cream"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="item-name-en">{t("form.nameEnLabel")}</Label>
                    <Input
                      id="item-name-en"
                      required
                      value={form.nameEn}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, nameEn: e.target.value }))
                      }
                      className="border-2 border-frog-ink bg-frog-cream"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="item-desc-fr">{t("form.descFrLabel")}</Label>
                    <Input
                      id="item-desc-fr"
                      value={form.descriptionFr}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          descriptionFr: e.target.value,
                        }))
                      }
                      className="border-2 border-frog-ink bg-frog-cream"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="item-desc-en">{t("form.descEnLabel")}</Label>
                    <Input
                      id="item-desc-en"
                      value={form.descriptionEn}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          descriptionEn: e.target.value,
                        }))
                      }
                      className="border-2 border-frog-ink bg-frog-cream"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="item-price">{t("form.priceMadLabel")}</Label>
                    <Input
                      id="item-price"
                      inputMode="decimal"
                      value={form.priceMad}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, priceMad: e.target.value }))
                      }
                      placeholder={t("form.priceMadPlaceholder")}
                      className="border-2 border-frog-ink bg-frog-cream font-mono"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="item-status">{t("form.statusLabel")}</Label>
                    <select
                      id="item-status"
                      value={form.status}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          status: e.target.value as CatalogItemStatus,
                        }))
                      }
                      className="flex h-10 w-full rounded-md border-2 border-frog-ink bg-frog-cream px-3 text-sm text-frog-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
                    >
                      {CATALOG_ITEM_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {statusLabel(st)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="item-sort">{t("form.sortOrderLabel")}</Label>
                    <Input
                      id="item-sort"
                      type="number"
                      value={form.sortOrder}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          sortOrder: e.target.value,
                        }))
                      }
                      className="border-2 border-frog-ink bg-frog-cream font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-2.5 rounded-lg border-2 border-frog-ink/30 bg-frog-cream p-3">
                  <div className="flex items-center gap-2.5">
                    <Checkbox
                      id="item-available"
                      checked={form.isAvailable}
                      onCheckedChange={(checked) =>
                        setForm((prev) => ({
                          ...prev,
                          isAvailable: checked === true,
                        }))
                      }
                    />
                    <Label htmlFor="item-available" className="cursor-pointer">
                      {t("form.isAvailableLabel")}
                    </Label>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <Checkbox
                      id="item-reward-eligible"
                      checked={form.isRewardEligible}
                      onCheckedChange={(checked) =>
                        setForm((prev) => ({
                          ...prev,
                          isRewardEligible: checked === true,
                        }))
                      }
                    />
                    <Label
                      htmlFor="item-reward-eligible"
                      className="cursor-pointer"
                    >
                      {t("form.isRewardEligibleLabel")}
                    </Label>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <Checkbox
                      id="item-signature"
                      checked={form.isHouseSignature}
                      onCheckedChange={(checked) =>
                        setForm((prev) => ({
                          ...prev,
                          isHouseSignature: checked === true,
                        }))
                      }
                    />
                    <Label htmlFor="item-signature" className="cursor-pointer">
                      {t("form.isHouseSignatureLabel")}
                    </Label>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="item-reason">{t("form.reasonLabel")}</Label>
                  <Input
                    id="item-reason"
                    required
                    minLength={3}
                    value={form.reason}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, reason: e.target.value }))
                    }
                    placeholder={t("form.reasonPlaceholder")}
                    className="border-2 border-frog-ink bg-frog-cream"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="submit"
                    variant="lime"
                    disabled={isPending}
                    className="flex-1"
                  >
                    {isPending
                      ? tCommon("saving")
                      : form.id
                        ? t("form.submitUpdate")
                        : t("form.submitCreate")}
                  </Button>
                  {form.id ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleResetForm}
                    >
                      {tCommon("cancel")}
                    </Button>
                  ) : null}
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
