"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  FileEdit,
  ImagePlus,
  Info,
  Plus,
  Send,
  TicketCheck,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  uploadAdminEventImageAction,
  upsertAdminEventAction,
} from "@/app/actions/admin";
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
  ADMIN_EVENT_STATUSES,
  type AdminEventStatus,
} from "@/lib/admin/schemas";
import type {
  AdminErrorCode,
  AdminEventRow,
  AdminStoreRow,
} from "@/lib/admin/server";
import {
  casablancaDatetimeLocalToIso,
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
  isoToCasablancaDatetimeLocal,
} from "@/lib/format";
import { cn } from "@/lib/utils";

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

function isSafeEventImagePath(value: string): boolean {
  if (value.length > 500) return false;
  if (value.startsWith("/")) {
    return !value.startsWith("//") && !value.includes("..");
  }
  return value.startsWith("https://");
}

interface EventsManagerPanelProps {
  events: AdminEventRow[];
  stores: AdminStoreRow[];
  isAdmin: boolean;
  locale: "fr" | "en";
}

interface EventFormState {
  id: number | null;
  storeId: number;
  slug: string;
  titleFr: string;
  titleEn: string;
  descriptionFr: string;
  descriptionEn: string;
  startsAt: string;
  endsAt: string;
  capacity: string;
  priceMad: string;
  status: AdminEventStatus;
  imagePath: string;
  reason: string;
}

function slugifyTitle(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

function centimesToMadInput(centimes: number): string {
  if (centimes <= 0) return "0";
  if (centimes % 100 === 0) return String(centimes / 100);
  return (centimes / 100).toFixed(2);
}

function parseEventPriceMadToCentimes(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");
  if (normalized === "") return 0;
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }
  const centimes = Math.round(parsed * 100);
  if (!Number.isInteger(centimes) || centimes < 0 || centimes > 10_000_000) {
    return null;
  }
  return centimes;
}

function normalizeEventStatus(raw: string): AdminEventStatus {
  if (
    raw === "draft" ||
    raw === "published" ||
    raw === "cancelled" ||
    raw === "completed"
  ) {
    return raw;
  }
  return "draft";
}

function createEmptyForm(stores: readonly AdminStoreRow[]): EventFormState {
  return {
    id: null,
    storeId: stores[0]?.id ?? 0,
    slug: "",
    titleFr: "",
    titleEn: "",
    descriptionFr: "",
    descriptionEn: "",
    startsAt: "",
    endsAt: "",
    capacity: "12",
    priceMad: "0",
    status: "draft",
    imagePath: "",
    reason: "",
  };
}

export function EventsManagerPanel({
  events,
  stores,
  isAdmin,
  locale,
}: EventsManagerPanelProps) {
  const router = useRouter();
  const t = useTranslations("admin.events");
  const tCommon = useTranslations("admin.common");
  const tOverview = useTranslations("admin.overview");

  const formSectionRef = useRef<HTMLDivElement | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement | null>(null);

  const [eventList, setEventList] = useState<AdminEventRow[]>(events);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<EventFormState>(() =>
    createEmptyForm(stores),
  );
  const [editingConfirmedCount, setEditingConfirmedCount] = useState(0);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [busyEventId, setBusyEventId] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setEventList(events);
  }, [events]);

  const storeById = useMemo(() => {
    const map = new Map<number, AdminStoreRow>();
    for (const store of stores) {
      map.set(store.id, store);
    }
    return map;
  }, [stores]);

  function statusBadgeVariant(status: string) {
    if (status === "published") return "lime" as const;
    if (status === "completed") return "default" as const;
    if (status === "cancelled") return "destructive" as const;
    return "sage" as const;
  }

  function statusLabel(status: string) {
    if (status === "published") return tCommon("published");
    if (status === "completed") return tCommon("completed");
    if (status === "cancelled") return tCommon("cancelled");
    if (status === "draft") return tCommon("draft");
    return status;
  }

  function mapErrorMessage(code: AdminErrorCode): string {
    if (code === "unauthorized") return tCommon("errorUnauthorized");
    if (code === "conflict") return t("errors.slugConflict");
    if (code === "business_rule") return t("errors.businessRule");
    if (code === "not_found") return tCommon("errorNotFound");
    if (code === "validation") return tCommon("errorValidation");
    return tCommon("errorUnknown");
  }

  function handleOpenCreateForm() {
    setFeedback(null);
    setImageUploadError(null);
    if (isFormOpen && form.id === null) {
      setIsFormOpen(false);
      return;
    }
    setForm(createEmptyForm(stores));
    setEditingConfirmedCount(0);
    setSlugManuallyEdited(false);
    setIsFormOpen(true);
    requestAnimationFrame(() => {
      formSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  function handleOpenEditForm(event: AdminEventRow) {
    setFeedback(null);
    setImageUploadError(null);
    setForm({
      id: event.id,
      storeId: event.storeId,
      slug: event.slug,
      titleFr: event.titleFr,
      titleEn: event.titleEn,
      descriptionFr: event.descriptionFr,
      descriptionEn: event.descriptionEn,
      startsAt: isoToCasablancaDatetimeLocal(event.startsAt),
      endsAt: isoToCasablancaDatetimeLocal(event.endsAt),
      capacity: String(event.capacity),
      priceMad: centimesToMadInput(event.priceCentimes),
      status: normalizeEventStatus(event.status),
      imagePath: event.imagePath ?? "",
      reason: "",
    });
    setEditingConfirmedCount(event.confirmedCount);
    setSlugManuallyEdited(true);
    setIsFormOpen(true);
    requestAnimationFrame(() => {
      formSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  function handleCloseForm() {
    setIsFormOpen(false);
    setForm(createEmptyForm(stores));
    setEditingConfirmedCount(0);
    setSlugManuallyEdited(false);
    setImageUploadError(null);
  }

  async function handleImageFileChange(
    e: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageUploadError(null);

    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
      setImageUploadError(t("errors.imageTypeInvalid"));
      if (imageFileInputRef.current) {
        imageFileInputRef.current.value = "";
      }
      return;
    }

    if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
      setImageUploadError(t("errors.imageTooLarge"));
      if (imageFileInputRef.current) {
        imageFileInputRef.current.value = "";
      }
      return;
    }

    setIsUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const result = await uploadAdminEventImageAction(formData);
      if (!result.ok) {
        setImageUploadError(
          result.error.code === "unauthorized"
            ? tCommon("errorUnauthorized")
            : t("errors.imageUploadFailed"),
        );
        return;
      }
      setForm((prev) => ({ ...prev, imagePath: result.data.imagePath }));
    } catch {
      setImageUploadError(t("errors.imageUploadFailed"));
    } finally {
      setIsUploadingImage(false);
      if (imageFileInputRef.current) {
        imageFileInputRef.current.value = "";
      }
    }
  }

  function handleTitleFrChange(value: string) {
    setForm((prev) => {
      const next: EventFormState = { ...prev, titleFr: value };
      if (prev.id === null && !slugManuallyEdited) {
        next.slug = slugifyTitle(value || prev.titleEn);
      }
      return next;
    });
  }

  function handleTitleEnChange(value: string) {
    setForm((prev) => {
      const next: EventFormState = { ...prev, titleEn: value };
      if (prev.id === null && !slugManuallyEdited && !prev.titleFr.trim()) {
        next.slug = slugifyTitle(value);
      }
      return next;
    });
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    if (!form.storeId || form.storeId <= 0) {
      setFeedback({ type: "error", message: t("errors.noStore") });
      return;
    }

    const titleFr = form.titleFr.trim();
    const titleEn = form.titleEn.trim();
    if (titleFr.length < 2 || titleEn.length < 2) {
      setFeedback({ type: "error", message: t("errors.titleRequired") });
      return;
    }

    const slug = form.slug.trim().toLowerCase();
    if (slug.length < 2 || slug.length > 120 || !SLUG_REGEX.test(slug)) {
      setFeedback({ type: "error", message: t("errors.slugInvalid") });
      return;
    }

    const descriptionFr = form.descriptionFr.trim();
    const descriptionEn = form.descriptionEn.trim();
    if (descriptionFr.length < 3 || descriptionEn.length < 3) {
      setFeedback({
        type: "error",
        message: t("errors.descriptionRequired"),
      });
      return;
    }

    const startsAtIso = casablancaDatetimeLocalToIso(form.startsAt);
    const endsAtIso = casablancaDatetimeLocalToIso(form.endsAt);
    if (!startsAtIso || !endsAtIso) {
      setFeedback({ type: "error", message: t("errors.datesRequired") });
      return;
    }
    if (Date.parse(endsAtIso) <= Date.parse(startsAtIso)) {
      setFeedback({ type: "error", message: t("errors.endBeforeStart") });
      return;
    }

    const parsedCapacity = Number.parseInt(form.capacity.trim(), 10);
    if (
      !Number.isInteger(parsedCapacity) ||
      parsedCapacity < 1 ||
      parsedCapacity > 500
    ) {
      setFeedback({ type: "error", message: t("errors.capacityInvalid") });
      return;
    }
    if (form.id !== null && parsedCapacity < editingConfirmedCount) {
      setFeedback({
        type: "error",
        message: t("errors.capacityBelowConfirmed", {
          confirmed: editingConfirmedCount,
        }),
      });
      return;
    }

    const priceCentimes = parseEventPriceMadToCentimes(form.priceMad);
    if (priceCentimes === null) {
      setFeedback({ type: "error", message: t("errors.priceInvalid") });
      return;
    }

    const trimmedImagePath = form.imagePath.trim();
    if (
      trimmedImagePath.length > 0 &&
      !isSafeEventImagePath(trimmedImagePath)
    ) {
      setFeedback({ type: "error", message: t("errors.imagePathInvalid") });
      return;
    }

    const reason = form.reason.trim() || undefined;
    const isUpdate = form.id !== null;

    startTransition(async () => {
      const result = await upsertAdminEventAction({
        id: form.id,
        storeId: form.storeId,
        slug,
        titleFr,
        titleEn,
        descriptionFr,
        descriptionEn,
        startsAt: startsAtIso,
        endsAt: endsAtIso,
        capacity: parsedCapacity,
        priceCentimes,
        status: form.status,
        imagePath: trimmedImagePath || null,
        reason,
      });

      if (!result.ok) {
        setFeedback({
          type: "error",
          message: mapErrorMessage(result.error.code),
        });
        return;
      }

      const saved = result.data;
      setEventList((prev) => {
        const exists = prev.some((row) => row.id === saved.id);
        if (exists) {
          return prev.map((row) => (row.id === saved.id ? saved : row));
        }
        return [saved, ...prev];
      });
      setIsFormOpen(false);
      setForm(createEmptyForm(stores));
      setEditingConfirmedCount(0);
      setSlugManuallyEdited(false);
      setFeedback({
        type: "success",
        message: isUpdate
          ? t("form.savedUpdateSuccess")
          : t("form.savedCreateSuccess"),
      });
      router.refresh();
    });
  }

  function handleQuickStatusChange(
    event: AdminEventRow,
    nextStatus: AdminEventStatus,
    auditReason: string,
    successMessage: string,
  ) {
    setFeedback(null);
    setBusyEventId(event.id);

    startTransition(async () => {
      const result = await upsertAdminEventAction({
        id: event.id,
        storeId: event.storeId,
        slug: event.slug,
        titleFr: event.titleFr,
        titleEn: event.titleEn,
        descriptionFr: event.descriptionFr,
        descriptionEn: event.descriptionEn,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        capacity: event.capacity,
        priceCentimes: event.priceCentimes,
        status: nextStatus,
        imagePath: event.imagePath,
        reason: auditReason,
      });

      setBusyEventId(null);

      if (!result.ok) {
        setFeedback({
          type: "error",
          message: mapErrorMessage(result.error.code),
        });
        return;
      }

      const saved = result.data;
      setEventList((prev) =>
        prev.map((row) => (row.id === saved.id ? saved : row)),
      );
      setFeedback({ type: "success", message: successMessage });
      router.refresh();
    });
  }

  const editingTitle = locale === "en" ? form.titleEn : form.titleFr;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Stitch v2.1 Editorial Header */}
      <header className="rounded-2xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <FrogLogo variant="icon" size="md" className="mt-0.5 shrink-0" />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-frog-espresso">
                  {t("eyebrow")}
                </p>
                {isAdmin ? (
                  <Badge variant="espresso">
                    {tOverview("quickLinks.adminOnlyBadge")}
                  </Badge>
                ) : null}
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-frog-ink sm:text-3xl">
                {t("title")}
              </h1>
              <p className="max-w-2xl text-sm text-frog-espresso">
                {t("subtitle")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Badge variant="outline">
              {t("count", { count: eventList.length })}
            </Badge>
            <Button asChild variant="outline" size="sm" className="min-h-10">
              <Link href="/staff/check-in">
                <TicketCheck className="h-4 w-4" aria-hidden="true" />
                {t("checkInCta")}
              </Link>
            </Button>
            {isAdmin ? (
              <Button
                type="button"
                variant={isFormOpen && form.id === null ? "secondary" : "lime"}
                size="sm"
                className="min-h-10"
                disabled={stores.length === 0}
                onClick={handleOpenCreateForm}
              >
                {isFormOpen && form.id === null ? (
                  <>
                    <X className="h-4 w-4" aria-hidden="true" />
                    {t("closeFormCta")}
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {t("createCta")}
                  </>
                )}
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      {/* Read-only notice for manager role */}
      {!isAdmin ? (
        <div className="flex items-start gap-2.5 rounded-xl border-2 border-frog-ink bg-frog-sage/35 px-4 py-3 text-xs font-medium text-frog-ink shadow-frog-sm sm:text-sm">
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-frog-forest"
            aria-hidden="true"
          />
          <p>{t("readOnlyNotice")}</p>
        </div>
      ) : null}

      {isAdmin && stores.length === 0 ? (
        <div className="flex items-start gap-2.5 rounded-xl border-2 border-frog-ink bg-frog-lime/25 px-4 py-3 text-xs font-medium text-frog-ink shadow-frog-sm sm:text-sm">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-frog-espresso"
            aria-hidden="true"
          />
          <p>{t("noStoreWarning")}</p>
        </div>
      ) : null}

      {/* Live region for success / error feedback */}
      <div aria-live="polite" className="min-h-0">
        {feedback ? (
          <div
            role={feedback.type === "error" ? "alert" : "status"}
            className={cn(
              "flex items-center gap-2.5 rounded-xl border-2 border-frog-ink px-4 py-3 text-sm font-medium shadow-frog-sm",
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
      </div>

      {/* Create / Edit Event Form (Admin only) */}
      {isAdmin && isFormOpen ? (
        <div ref={formSectionRef} className="scroll-mt-24">
          <section
            aria-labelledby="event-form-heading"
            className="rounded-2xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog sm:p-6"
          >
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b-2 border-frog-ink/15 pb-4">
              <div className="space-y-1">
                <h2
                  id="event-form-heading"
                  className="font-display text-xl font-bold text-frog-ink"
                >
                  {form.id !== null
                    ? t("form.editTitle", { title: editingTitle || form.slug })
                    : t("form.createTitle")}
                </h2>
                <p className="text-xs text-frog-espresso sm:text-sm">
                  {t("form.subtitle")}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-10"
                onClick={handleCloseForm}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                {tCommon("cancel")}
              </Button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="event-store">{t("form.storeLabel")}</Label>
                  <select
                    id="event-store"
                    required
                    value={form.storeId}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        storeId: Number.parseInt(e.target.value, 10),
                      }))
                    }
                    className="flex h-10 w-full rounded-md border-2 border-frog-ink bg-frog-cream px-3 text-sm text-frog-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
                  >
                    {stores.map((store) => (
                      <option key={store.id} value={store.id}>
                        {store.name} ({store.city})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="event-status">{t("form.statusLabel")}</Label>
                  <select
                    id="event-status"
                    value={form.status}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        status: e.target.value as AdminEventStatus,
                      }))
                    }
                    className="flex h-10 w-full rounded-md border-2 border-frog-ink bg-frog-cream px-3 text-sm text-frog-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
                  >
                    {ADMIN_EVENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {statusLabel(st)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="event-title-fr">
                    {t("form.titleFrLabel")}
                  </Label>
                  <Input
                    id="event-title-fr"
                    required
                    minLength={2}
                    maxLength={160}
                    value={form.titleFr}
                    onChange={(e) => handleTitleFrChange(e.target.value)}
                    placeholder={t("form.titleFrPlaceholder")}
                    className="border-2 border-frog-ink bg-frog-cream"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="event-title-en">
                    {t("form.titleEnLabel")}
                  </Label>
                  <Input
                    id="event-title-en"
                    required
                    minLength={2}
                    maxLength={160}
                    value={form.titleEn}
                    onChange={(e) => handleTitleEnChange(e.target.value)}
                    placeholder={t("form.titleEnPlaceholder")}
                    className="border-2 border-frog-ink bg-frog-cream"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="event-slug">{t("form.slugLabel")}</Label>
                <Input
                  id="event-slug"
                  required
                  minLength={2}
                  maxLength={120}
                  value={form.slug}
                  onChange={(e) => {
                    setSlugManuallyEdited(true);
                    setForm((prev) => ({
                      ...prev,
                      slug: e.target.value.toLowerCase(),
                    }));
                  }}
                  placeholder={t("form.slugPlaceholder")}
                  className="border-2 border-frog-ink bg-frog-cream font-mono text-xs"
                />
                <p className="text-xs text-frog-espresso">
                  {t("form.slugHint")}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="event-desc-fr">
                    {t("form.descriptionFrLabel")}
                  </Label>
                  <textarea
                    id="event-desc-fr"
                    required
                    minLength={3}
                    maxLength={2000}
                    rows={3}
                    value={form.descriptionFr}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        descriptionFr: e.target.value,
                      }))
                    }
                    placeholder={t("form.descriptionFrPlaceholder")}
                    className="flex min-h-24 w-full rounded-md border-2 border-frog-ink bg-frog-cream px-3 py-2 text-sm text-frog-ink placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="event-desc-en">
                    {t("form.descriptionEnLabel")}
                  </Label>
                  <textarea
                    id="event-desc-en"
                    required
                    minLength={3}
                    maxLength={2000}
                    rows={3}
                    value={form.descriptionEn}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        descriptionEn: e.target.value,
                      }))
                    }
                    placeholder={t("form.descriptionEnPlaceholder")}
                    className="flex min-h-24 w-full rounded-md border-2 border-frog-ink bg-frog-cream px-3 py-2 text-sm text-frog-ink placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="event-starts-at">
                    {t("form.startsAtLabel")}
                  </Label>
                  <Input
                    id="event-starts-at"
                    type="datetime-local"
                    required
                    value={form.startsAt}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, startsAt: e.target.value }))
                    }
                    className="border-2 border-frog-ink bg-frog-cream font-mono text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="event-ends-at">{t("form.endsAtLabel")}</Label>
                  <Input
                    id="event-ends-at"
                    type="datetime-local"
                    required
                    value={form.endsAt}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, endsAt: e.target.value }))
                    }
                    className="border-2 border-frog-ink bg-frog-cream font-mono text-xs"
                  />
                </div>
              </div>
              <p className="font-mono text-[11px] text-frog-espresso">
                {t("form.timezoneHint")}
              </p>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="event-capacity">
                    {t("form.capacityLabel")}
                  </Label>
                  <Input
                    id="event-capacity"
                    type="number"
                    required
                    min={Math.max(1, editingConfirmedCount)}
                    max={500}
                    step={1}
                    value={form.capacity}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, capacity: e.target.value }))
                    }
                    className="border-2 border-frog-ink bg-frog-cream font-mono"
                  />
                  {form.id !== null && editingConfirmedCount > 0 ? (
                    <p className="text-xs font-medium text-frog-espresso">
                      {t("form.capacityConfirmedHint", {
                        confirmed: editingConfirmedCount,
                      })}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="event-price-mad">
                    {t("form.priceMadLabel")}
                  </Label>
                  <Input
                    id="event-price-mad"
                    inputMode="decimal"
                    value={form.priceMad}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, priceMad: e.target.value }))
                    }
                    placeholder={t("form.priceMadPlaceholder")}
                    className="border-2 border-frog-ink bg-frog-cream font-mono"
                  />
                  <p className="text-xs text-frog-espresso">
                    {t("form.priceMadHint")}
                  </p>
                </div>
              </div>

              {/* Optional Workshop Image Upload & Preview */}
              <div className="space-y-3 rounded-xl border-2 border-frog-ink/25 bg-frog-cream/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <Label
                      htmlFor="event-image-path"
                      className="inline-flex items-center gap-1.5"
                    >
                      <ImagePlus
                        className="h-4 w-4 text-frog-forest"
                        aria-hidden="true"
                      />
                      <span>{t("form.imageLabel")}</span>
                    </Label>
                    <p className="text-xs text-frog-espresso">
                      {t("form.imageHint")}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={imageFileInputRef}
                      id="event-image-file"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleImageFileChange}
                      disabled={isUploadingImage || isPending}
                      className="sr-only"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-9"
                      disabled={isUploadingImage || isPending}
                      onClick={() => imageFileInputRef.current?.click()}
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      {isUploadingImage
                        ? t("form.imageUploading")
                        : t("form.imageUploadCta")}
                    </Button>
                    {form.imagePath.trim().length > 0 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-9 text-destructive hover:text-destructive"
                        disabled={isUploadingImage || isPending}
                        onClick={() => {
                          setImageUploadError(null);
                          setForm((prev) => ({ ...prev, imagePath: "" }));
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("form.imageRemoveCta")}
                      </Button>
                    ) : null}
                  </div>
                </div>

                <Input
                  id="event-image-path"
                  maxLength={500}
                  value={form.imagePath}
                  onChange={(e) => {
                    setImageUploadError(null);
                    setForm((prev) => ({ ...prev, imagePath: e.target.value }));
                  }}
                  placeholder={t("form.imagePathPlaceholder")}
                  className="border-2 border-frog-ink bg-frog-paper font-mono text-xs"
                />

                {imageUploadError ? (
                  <p
                    role="alert"
                    className="flex items-center gap-1.5 text-xs font-medium text-destructive"
                  >
                    <AlertTriangle
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{imageUploadError}</span>
                  </p>
                ) : null}

                {form.imagePath.trim().length > 0 &&
                isSafeEventImagePath(form.imagePath.trim()) ? (
                  <div className="space-y-1.5">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-frog-espresso">
                      {t("form.imagePreviewLabel")}
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={form.imagePath.trim()}
                      alt={editingTitle || t("form.imagePreviewAlt")}
                      className="h-40 w-full rounded-xl border-2 border-frog-ink object-cover"
                    />
                  </div>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="event-reason">{t("form.reasonLabel")}</Label>
                <Input
                  id="event-reason"
                  maxLength={240}
                  value={form.reason}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, reason: e.target.value }))
                  }
                  placeholder={t("form.reasonPlaceholder")}
                  className="border-2 border-frog-ink bg-frog-cream"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t-2 border-frog-ink/15 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-10"
                  disabled={isPending}
                  onClick={handleCloseForm}
                >
                  {tCommon("cancel")}
                </Button>
                <Button
                  type="submit"
                  variant="lime"
                  className="min-h-10"
                  disabled={isPending}
                >
                  {isPending
                    ? tCommon("saving")
                    : form.id !== null
                      ? t("form.submitUpdate")
                      : t("form.submitCreate")}
                </Button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {/* Events Grid or Empty State */}
      {eventList.length === 0 ? (
        <Card className="bg-frog-paper">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-frog-ink bg-frog-sage/45">
              <Calendar className="h-6 w-6 text-frog-ink" aria-hidden="true" />
            </div>
            <h2 className="font-display text-lg font-bold text-frog-ink">
              {t("empty.title")}
            </h2>
            <p className="max-w-md text-sm text-frog-espresso">
              {t("empty.body")}
            </p>
            {isAdmin && stores.length > 0 ? (
              <Button
                type="button"
                variant="lime"
                className="mt-2 min-h-10"
                onClick={handleOpenCreateForm}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t("createCta")}
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {eventList.map((event) => {
            const title = locale === "en" ? event.titleEn : event.titleFr;
            const store = storeById.get(event.storeId);
            const priceText =
              event.priceCentimes > 0
                ? formatMad(event.priceCentimes, { locale })
                : tCommon("free");
            const fillPct =
              event.capacity > 0
                ? Math.min(
                    100,
                    Math.round((event.confirmedCount / event.capacity) * 100),
                  )
                : 0;
            const isBusy = busyEventId === event.id;

            return (
              <Card
                key={event.id}
                className="overflow-hidden border-2 border-frog-ink bg-frog-paper shadow-frog"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-frog-ink bg-frog-forest px-5 py-2.5 text-frog-cream">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusBadgeVariant(event.status)}>
                      {statusLabel(event.status)}
                    </Badge>
                    {store ? (
                      <span className="font-mono text-[11px] text-frog-cream/85">
                        {store.name}
                      </span>
                    ) : null}
                  </div>
                  <span className="break-all font-mono text-[11px] text-frog-sage">
                    {t("slugLabel")}: {event.slug}
                  </span>
                </div>

                {event.imagePath ? (
                  <div className="border-b-2 border-frog-ink bg-frog-cream">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={event.imagePath}
                      alt={title}
                      loading="lazy"
                      className="h-40 w-full object-cover"
                    />
                  </div>
                ) : null}

                <CardHeader className="space-y-2">
                  <CardTitle className="break-words text-lg">{title}</CardTitle>
                  <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-frog-espresso">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatCasablancaDate(event.startsAt, locale)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatCasablancaTime(event.startsAt, locale)} –{" "}
                      {formatCasablancaTime(event.endsAt, locale)}
                    </span>
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4 border-t border-frog-ink/15 pt-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-frog-ink">
                        <Users
                          className="h-4 w-4 text-frog-forest"
                          aria-hidden="true"
                        />
                        {t("confirmedOfCapacity", {
                          confirmed: event.confirmedCount,
                          capacity: event.capacity,
                        })}
                      </span>
                      <Badge variant="outline">{priceText}</Badge>
                    </div>
                    <div
                      aria-hidden="true"
                      className="h-2 w-full overflow-hidden rounded-full border border-frog-ink bg-frog-cream"
                    >
                      <div
                        className="h-full bg-frog-lime"
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-frog-ink/15 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="min-h-10"
                      >
                        <Link href="/staff/check-in">
                          <TicketCheck className="h-4 w-4" aria-hidden="true" />
                          {t("checkInCta")}
                        </Link>
                      </Button>

                      {event.status === "published" ? (
                        <Button
                          asChild
                          variant="ghost"
                          size="sm"
                          className="min-h-10"
                        >
                          <Link href={`/events/${event.slug}`}>
                            <ExternalLink
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            {t("previewPublicCta")}
                          </Link>
                        </Button>
                      ) : null}
                    </div>

                    {isAdmin ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="min-h-10"
                          disabled={isPending || isBusy}
                          onClick={() => handleOpenEditForm(event)}
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          {t("actions.edit")}
                        </Button>

                        {event.status === "draft" ? (
                          <Button
                            type="button"
                            variant="lime"
                            size="sm"
                            className="min-h-10"
                            disabled={isPending || isBusy}
                            onClick={() =>
                              handleQuickStatusChange(
                                event,
                                "published",
                                t("actions.auditPublish", { slug: event.slug }),
                                t("actions.publishedSuccess"),
                              )
                            }
                          >
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            {isBusy
                              ? t("actions.updating")
                              : t("actions.publish")}
                          </Button>
                        ) : null}

                        {event.status === "published" ? (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="min-h-10"
                              disabled={isPending || isBusy}
                              onClick={() =>
                                handleQuickStatusChange(
                                  event,
                                  "draft",
                                  t("actions.auditDraft", { slug: event.slug }),
                                  t("actions.draftSuccess"),
                                )
                              }
                            >
                              <FileEdit
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              {isBusy
                                ? t("actions.updating")
                                : t("actions.unpublish")}
                            </Button>

                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              className="min-h-10"
                              disabled={isPending || isBusy}
                              onClick={() =>
                                handleQuickStatusChange(
                                  event,
                                  "cancelled",
                                  t("actions.auditCancel", {
                                    slug: event.slug,
                                  }),
                                  t("actions.cancelledSuccess"),
                                )
                              }
                            >
                              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                              {isBusy
                                ? t("actions.updating")
                                : t("actions.cancelEvent")}
                            </Button>
                          </>
                        ) : null}

                        {event.status === "cancelled" ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="min-h-10"
                            disabled={isPending || isBusy}
                            onClick={() =>
                              handleQuickStatusChange(
                                event,
                                "draft",
                                t("actions.auditRestoreDraft", {
                                  slug: event.slug,
                                }),
                                t("actions.draftSuccess"),
                              )
                            }
                          >
                            <FileEdit
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            {isBusy
                              ? t("actions.updating")
                              : t("actions.restoreDraft")}
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
