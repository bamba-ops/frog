"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Coffee,
  Disc3,
  Lock,
  QrCode,
  Radio,
  ShieldCheck,
  Shirt,
  Sparkles,
  Stamp,
  Ticket,
  User,
  Wallet,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  AnalogBarcode,
  CassetteTapeStrip,
  ConceptVisualFrame,
} from "@/components/brand/analog-motifs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { PublicMenuItem, PublicMenuSnapshot } from "@/lib/catalog/public";
import type { MemberEventBookingSnapshot } from "@/lib/events/server";
import { formatCasablancaDate, formatMad } from "@/lib/format";
import type { MemberSaleSnapshot } from "@/lib/loyalty/server";
import type { PublicMerchSnapshot } from "@/lib/merch/server";
import { cn } from "@/lib/utils";

type MemberHomeTab = "dispatch" | "passport";
type KnownMenuTag = "hot" | "iced" | "house_favorite" | "signature";

const KNOWN_MENU_TAGS: ReadonlySet<string> = new Set<KnownMenuTag>([
  "hot",
  "iced",
  "house_favorite",
  "signature",
]);

function isKnownMenuTag(tag: string): tag is KnownMenuTag {
  return KNOWN_MENU_TAGS.has(tag);
}

function getLocalizedText(
  fr: string | null,
  en: string | null,
  locale: "fr" | "en",
): string | null {
  return locale === "en" ? (en ?? fr) : (fr ?? en);
}

interface VerifiedPassportVisit {
  id: string;
  kind: "sale" | "workshop";
  occurredAt: string;
  title: string;
  meta: string;
}

export interface ClubDispatchDashboardProps {
  locale: "fr" | "en";
  firstName: string;
  fullName: string;
  memberCode: string;
  membershipStatus: string;
  pointsAvailable: number;
  pointsHeld: number;
  lifetimePointsEarned: number;
  spendCarryCentimes: number;
  staffRoles: string[];
  recentSales: MemberSaleSnapshot[];
  bookings: MemberEventBookingSnapshot[];
  menu: PublicMenuSnapshot;
  merch: PublicMerchSnapshot;
}

export function ClubDispatchDashboard({
  locale,
  firstName,
  fullName,
  memberCode,
  membershipStatus,
  pointsAvailable,
  pointsHeld,
  lifetimePointsEarned,
  spendCarryCentimes,
  staffRoles,
  recentSales,
  bookings,
  menu,
  merch,
}: ClubDispatchDashboardProps) {
  const t = useTranslations("club.home");
  const tCommon = useTranslations("common");
  const tMenu = useTranslations("menu");
  const tNav = useTranslations("nav");

  const [activeTab, setActiveTab] = useState<MemberHomeTab>("dispatch");

  const isStaff = staffRoles.length > 0;
  const isManagerOrAdmin = staffRoles.some(
    (role) => role === "manager" || role === "admin",
  );
  const isMembershipActive = membershipStatus === "active";

  // Featured Today's Cut: published house signature first, else first published priced menu item
  const todaysCut: PublicMenuItem | null = useMemo(() => {
    if (menu.items.length === 0) return null;
    return (
      menu.items.find((item) => item.isHouseSignature) ?? menu.items[0] ?? null
    );
  }, [menu.items]);

  // Up to 2 additional published menu items for Seasonal & Menu Highlights
  const highlightItems: PublicMenuItem[] = useMemo(() => {
    if (!todaysCut) return [];
    return menu.items.filter((item) => item.id !== todaysCut.id).slice(0, 2);
  }, [menu.items, todaysCut]);

  // First published priced merch item (if any) for the dark merch drop card
  const featuredMerchItem = merch.items[0] ?? null;

  // Coffee Passport: strictly driven by real verified sales + attended bookings
  const verifiedVisits: VerifiedPassportVisit[] = useMemo(() => {
    const saleVisits: VerifiedPassportVisit[] = recentSales
      .filter((sale) => sale.status !== "voided" && sale.status !== "refunded")
      .map((sale) => ({
        id: `sale-${sale.id}`,
        kind: "sale",
        occurredAt: sale.createdAt,
        title: formatMad(sale.netPaidCentimes, { locale }),
        meta:
          sale.pointsEarned > 0
            ? `+${sale.pointsEarned} PTS`
            : sale.externalReceiptId,
      }));

    const workshopVisits: VerifiedPassportVisit[] = bookings
      .filter((booking) => booking.status === "attended")
      .map((booking) => ({
        id: `booking-${booking.reservationId}`,
        kind: "workshop",
        occurredAt: booking.ticket?.checkedInAt ?? booking.createdAt,
        title:
          (booking.event
            ? getLocalizedText(
                booking.event.titleFr,
                booking.event.titleEn,
                locale,
              )
            : null) ?? `#${booking.eventId}`,
        meta: booking.ticket?.ticketCode ?? "",
      }));

    return [...saleVisits, ...workshopVisits].sort(
      (a, b) =>
        new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
    );
  }, [recentSales, bookings, locale]);

  const totalVisitsCount = verifiedVisits.length;
  const latestEightVisits = verifiedVisits.slice(0, 8);
  const sheetCurrent = Math.min(totalVisitsCount, 8);
  const sheetPercent = Math.round((sheetCurrent / 8) * 100);

  return (
    <div className="space-y-6">
      {/* Greeting Header (Stitch v2.1 Mockup #5) */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-frog-espresso">
              {t("eyebrow")}
            </span>
            <Badge variant="espresso">RIBBIT. WHATEVER.</Badge>
          </div>
          <h1 className="font-display text-3xl font-bold leading-tight text-frog-ink sm:text-4xl">
            {t("greeting", { firstName })}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/club/bookings">
              <Ticket className="h-4 w-4" aria-hidden="true" />
              {t("bookingsCta")}
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/club/profile">
              <User className="h-4 w-4" aria-hidden="true" />
              {t("profileButton")}
            </Link>
          </Button>
        </div>
      </div>

      {/* Electric-Lime Member Pass Hero Card (Mockup #5, zero fake tier per D009) */}
      <Link
        href="/club/card"
        className="block overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-lime p-5 text-frog-ink shadow-frog transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-frog-ink/85">
                {t("memberPass", { code: memberCode })}
              </p>
              <Badge
                variant={isMembershipActive ? "default" : "destructive"}
                className="font-mono text-[10px]"
              >
                {isMembershipActive ? t("statusActive") : t("statusInactive")}
              </Badge>
            </div>
            <p className="truncate font-display text-2xl font-bold sm:text-3xl">
              {fullName}
            </p>
            <p className="font-mono text-[11px] font-medium text-frog-ink/80">
              {t("draftTierNote")}
            </p>
          </div>

          <div className="shrink-0 rounded-xl border-2 border-frog-ink bg-frog-paper px-3.5 py-2 text-right shadow-frog-sm">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-frog-espresso">
              {t("availablePoints")}
            </p>
            <p className="font-display text-2xl font-bold tabular-nums text-frog-forest sm:text-3xl">
              {pointsAvailable} PTS
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 border-t-2 border-frog-ink/20 pt-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="space-y-3">
            <div className="max-w-[240px]">
              <AnalogBarcode
                code={memberCode}
                hideCaption
                barHeightClassName="h-8"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-semibold">
              <span>
                {t("carryLabel", {
                  amount: formatMad(spendCarryCentimes, { locale }),
                })}
              </span>
              {pointsHeld > 0 ? (
                <Badge variant="default">
                  {t("heldBadge", { points: pointsHeld })}
                </Badge>
              ) : null}
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider">
            <QrCode className="h-4 w-4" aria-hidden="true" />
            {t("tapForQr")}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
      </Link>

      {/* 2-Tab Switcher: Club Dispatch | Coffee Passport */}
      <div
        role="tablist"
        aria-label={t("tabs.ariaLabel")}
        className="grid grid-cols-2 gap-2 rounded-xl border-2 border-frog-ink bg-frog-paper p-1.5 shadow-frog-sm"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "dispatch"}
          aria-controls="member-tab-panel-dispatch"
          id="member-tab-dispatch"
          onClick={() => setActiveTab("dispatch")}
          className={cn(
            "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border-2 px-3 py-2 font-mono text-xs font-bold uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest",
            activeTab === "dispatch"
              ? "border-frog-ink bg-frog-lime text-frog-ink shadow-frog-sm"
              : "border-transparent text-frog-espresso hover:bg-frog-cream hover:text-frog-ink",
          )}
        >
          <Radio className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{t("tabs.dispatch")}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "passport"}
          aria-controls="member-tab-panel-passport"
          id="member-tab-passport"
          onClick={() => setActiveTab("passport")}
          className={cn(
            "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border-2 px-3 py-2 font-mono text-xs font-bold uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest",
            activeTab === "passport"
              ? "border-frog-ink bg-frog-lime text-frog-ink shadow-frog-sm"
              : "border-transparent text-frog-espresso hover:bg-frog-cream hover:text-frog-ink",
          )}
        >
          <Stamp className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{t("tabs.passport")}</span>
        </button>
      </div>

      {/* TAB 1: CLUB DISPATCH (Mockup #5) */}
      {activeTab === "dispatch" ? (
        <div
          id="member-tab-panel-dispatch"
          role="tabpanel"
          aria-labelledby="member-tab-dispatch"
          className="space-y-6"
        >
          {/* Today's Cut // Barista Select */}
          <section aria-labelledby="todays-cut-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full bg-frog-lime ring-2 ring-frog-ink"
                />
                <h2
                  id="todays-cut-heading"
                  className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-frog-ink"
                >
                  {t("dispatch.todaysCutEyebrow")}
                </h2>
              </div>
              <Badge variant="outline">{tCommon("counterOnlyBadge")}</Badge>
            </div>

            {todaysCut ? (
              <div className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog">
                <div className="grid gap-0 md:grid-cols-12">
                  <div className="p-4 sm:p-5 md:col-span-5">
                    <ConceptVisualFrame
                      conceptLabel={tMenu("conceptVisualBadge")}
                      tone="forest"
                      topLeftSlot={
                        todaysCut.isHouseSignature ? (
                          <Badge variant="lime" className="text-[10px]">
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            {t("dispatch.todaysCutTitle")}
                          </Badge>
                        ) : null
                      }
                      bottomRightSlot={
                        <span className="rounded-lg border-2 border-frog-ink bg-frog-lime px-3 py-1 font-mono text-sm font-extrabold text-frog-ink shadow-frog-sm">
                          {formatMad(todaysCut.priceCentimes, { locale })}
                        </span>
                      }
                    />
                  </div>

                  <div className="flex flex-col justify-between gap-4 p-5 md:col-span-7 md:pl-1">
                    <div className="space-y-2.5">
                      <h3 className="font-display text-2xl font-bold text-frog-ink">
                        {getLocalizedText(
                          todaysCut.nameFr,
                          todaysCut.nameEn,
                          locale,
                        )}
                      </h3>
                      {getLocalizedText(
                        todaysCut.descriptionFr,
                        todaysCut.descriptionEn,
                        locale,
                      ) ? (
                        <p className="text-sm leading-relaxed text-frog-espresso">
                          {getLocalizedText(
                            todaysCut.descriptionFr,
                            todaysCut.descriptionEn,
                            locale,
                          )}
                        </p>
                      ) : null}

                      {todaysCut.tags.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {todaysCut.tags.map((tag) => (
                            <Badge
                              key={tag}
                              variant="outline"
                              className="text-[10px]"
                            >
                              {isKnownMenuTag(tag)
                                ? tMenu(`tags.${tag}`)
                                : tag}
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-dashed border-frog-ink/20 pt-4">
                      <span className="font-mono text-[11px] font-semibold text-frog-espresso">
                        {t("dispatch.counterOrderNote")}
                      </span>
                      <Button asChild variant="lime" size="sm">
                        <Link href="/menu">
                          {t("dispatch.viewMenuCta")}
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                  <div className="space-y-1">
                    <p className="font-display text-lg font-bold text-frog-ink">
                      {t("dispatch.todaysCutTitle")}
                    </p>
                    <p className="text-sm text-frog-espresso">
                      {t("dispatch.counterOrderNote")}
                    </p>
                  </div>
                  <Button asChild variant="lime" size="sm">
                    <Link href="/menu">
                      {t("dispatch.viewMenuCta")}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            )}
          </section>

          {/* Seasonal & Menu Highlights (up to 2 published items, NO +ADD cart buttons per D007) */}
          {highlightItems.length > 0 ? (
            <section
              aria-labelledby="menu-highlights-heading"
              className="space-y-3"
            >
              <h2
                id="menu-highlights-heading"
                className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-frog-espresso"
              >
                {t("dispatch.highlightsTitle")}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {highlightItems.map((item) => {
                  const name = getLocalizedText(
                    item.nameFr,
                    item.nameEn,
                    locale,
                  );
                  const desc = getLocalizedText(
                    item.descriptionFr,
                    item.descriptionEn,
                    locale,
                  );
                  return (
                    <Link
                      key={item.id}
                      href="/menu"
                      className="group flex flex-col justify-between gap-3 rounded-xl border-2 border-frog-ink bg-frog-paper p-4 shadow-frog-sm transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <h3 className="truncate font-display text-lg font-bold text-frog-ink group-hover:text-frog-forest">
                            {name}
                          </h3>
                          {desc ? (
                            <p className="line-clamp-2 text-xs text-frog-espresso">
                              {desc}
                            </p>
                          ) : null}
                        </div>
                        <span className="shrink-0 rounded-md border-2 border-frog-ink bg-frog-cream px-2.5 py-1 font-mono text-xs font-bold tabular-nums text-frog-ink">
                          {formatMad(item.priceCentimes, { locale })}
                        </span>
                      </div>

                      <div className="flex items-center justify-between border-t border-frog-ink/15 pt-2.5 font-mono text-[11px] font-semibold uppercase text-frog-forest">
                        <span>{tCommon("counterOnlyBadge")}</span>
                        <span className="inline-flex items-center gap-1">
                          {t("dispatch.viewMenuCta")}
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Dark Merch Drop Card + Quick Wallet/Profile Cards */}
          <div className="grid gap-4 lg:grid-cols-12">
            <section
              aria-labelledby="merch-drop-heading"
              className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-forest text-frog-cream shadow-frog lg:col-span-7"
            >
              <div className="flex h-full flex-col justify-between gap-4 p-5 sm:p-6">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="lime" className="text-[10px]">
                      {t("dispatch.merchTeaserEyebrow")}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="border-frog-cream/30 bg-frog-ink/35 text-frog-cream text-[10px]"
                    >
                      {tCommon("counterOnlyBadge")}
                    </Badge>
                  </div>

                  {featuredMerchItem ? (
                    <>
                      <h2
                        id="merch-drop-heading"
                        className="font-display text-2xl font-bold text-frog-cream"
                      >
                        {getLocalizedText(
                          featuredMerchItem.nameFr,
                          featuredMerchItem.nameEn,
                          locale,
                        )}
                      </h2>
                      {getLocalizedText(
                        featuredMerchItem.descriptionFr,
                        featuredMerchItem.descriptionEn,
                        locale,
                      ) ? (
                        <p className="text-sm text-frog-sage">
                          {getLocalizedText(
                            featuredMerchItem.descriptionFr,
                            featuredMerchItem.descriptionEn,
                            locale,
                          )}
                        </p>
                      ) : null}
                      <p className="font-mono text-sm font-bold text-frog-lime tabular-nums">
                        {formatMad(featuredMerchItem.priceCentimes, { locale })}
                      </p>
                    </>
                  ) : (
                    <>
                      <h2
                        id="merch-drop-heading"
                        className="font-display text-2xl font-bold text-frog-cream"
                      >
                        {t("dispatch.merchTeaserTitle")}
                      </h2>
                      <p className="text-sm text-frog-sage">
                        {t("dispatch.merchTeaserBody")}
                      </p>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-frog-cream/20 pt-4">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-frog-sage">
                    <Shirt className="h-4 w-4 text-frog-lime" aria-hidden="true" />
                    {tCommon("counterOnlyBadge")}
                  </span>
                  <Button asChild variant="lime" size="sm">
                    <Link href="/merch">
                      {t("dispatch.viewMerchCta")}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              </div>
            </section>

            {/* Quick Wallet & Points Summary Card */}
            <Card className="flex flex-col justify-between lg:col-span-5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Wallet className="h-5 w-5 text-frog-forest" aria-hidden="true" />
                  {t("walletCardTitle")}
                </CardTitle>
                <CardDescription>{t("walletCardDesc")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Badge variant="sage">
                  {t("lifetimeBadge", { points: lifetimePointsEarned })}
                </Badge>
                <Button asChild variant="lime" size="sm" className="w-full">
                  <Link href="/club/wallet">{t("walletCardCta")}</Link>
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Staff-only notice (rendered strictly from DB staff_roles) */}
          {isStaff ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border-2 border-frog-ink bg-frog-forest p-5 text-frog-cream shadow-frog-sm">
              <div className="flex items-center gap-3">
                <ShieldCheck
                  className="h-6 w-6 shrink-0 text-frog-lime"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-display text-base font-bold">
                    {t("staffActiveTitle")}
                  </p>
                  <p className="font-mono text-xs text-frog-sage">
                    {t("staffRolesLabel", {
                      roles: staffRoles
                        .map((r) => r.toUpperCase())
                        .join(", "),
                    })}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button asChild variant="lime" size="sm" className="min-h-10">
                  <Link href="/staff/scan">
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    {t("staffOpenScanner")}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                {isManagerOrAdmin ? (
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="min-h-10 border-frog-cream/40 bg-frog-ink/40 text-frog-cream hover:bg-frog-ink/60 hover:text-frog-lime"
                  >
                    <Link href="/admin">
                      {tNav("admin")}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Analog Dispatch Footer Strip (Mockup #5 bottom) */}
          <div className="overflow-hidden rounded-xl border-2 border-frog-ink shadow-frog-sm">
            <CassetteTapeStrip
              label={t("dispatch.analogFooter")}
              rightLabel={tCommon("casablancaTz")}
            />
          </div>
        </div>
      ) : (
        /* TAB 2: COFFEE PASSPORT (Mockup #8 — strictly real sales + attended workshops) */
        <div
          id="member-tab-panel-passport"
          role="tabpanel"
          aria-labelledby="member-tab-passport"
          className="space-y-6"
        >
          {/* Progress Card */}
          <Card className="overflow-hidden border-2 border-frog-ink bg-frog-paper shadow-frog">
            <CardContent className="space-y-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-frog-espresso">
                    {t("passport.title")}
                  </p>
                  <p className="font-display text-2xl font-bold text-frog-ink sm:text-3xl">
                    {t("passport.visitsCount", { count: totalVisitsCount })}
                  </p>
                  <p className="text-sm text-frog-espresso">
                    {t("passport.subtitle")}
                  </p>
                </div>

                <Badge variant="lime" className="shrink-0 font-mono text-xs">
                  {t("passport.sheetProgress", { current: sheetCurrent })}
                </Badge>
              </div>

              <div
                role="progressbar"
                aria-label={t("passport.sheetProgress", {
                  current: sheetCurrent,
                })}
                aria-valuenow={sheetCurrent}
                aria-valuemin={0}
                aria-valuemax={8}
                className="h-3 w-full overflow-hidden rounded-full border-2 border-frog-ink bg-frog-cream"
              >
                <div
                  className="h-full bg-frog-lime transition-all"
                  style={{ width: `${sheetPercent}%` }}
                />
              </div>

              {totalVisitsCount > 8 ? (
                <p className="font-mono text-xs font-semibold text-frog-forest">
                  {t("passport.latestWindowNote", { total: totalVisitsCount })}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-dashed border-frog-ink/25 bg-frog-cream px-3.5 py-2.5 text-xs text-frog-espresso">
                <span>{t("passport.draftNoBonusNote")}</span>
                <Badge variant="outline">{tCommon("draftBadge")}</Badge>
              </div>
            </CardContent>
          </Card>

          {/* Clean Empty State Notice when 0 real visits exist */}
          {totalVisitsCount === 0 ? (
            <Card className="border-2 border-frog-ink bg-frog-paper shadow-frog-sm">
              <CardContent className="flex flex-col items-start gap-3 p-5 sm:p-6">
                <div className="flex items-center gap-2">
                  <Disc3
                    className="h-5 w-5 text-frog-forest"
                    aria-hidden="true"
                  />
                  <h2 className="font-display text-lg font-bold text-frog-ink">
                    {t("passport.emptyTitle")}
                  </h2>
                </div>
                <p className="text-sm text-frog-espresso">
                  {t("passport.emptyBody")}
                </p>
                <Button asChild variant="lime" size="sm">
                  <Link href="/club/card">
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    {t("tapForQr")}
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {/* 8-Slot Circular Stamp Grid (Mockup #8) */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            {Array.from({ length: 8 }, (_, index) => {
              const visit = latestEightVisits[index] ?? null;

              if (visit) {
                const shortDate = formatCasablancaDate(
                  visit.occurredAt,
                  locale,
                  { day: "numeric", month: "short" },
                );
                return (
                  <div
                    key={visit.id}
                    className="flex flex-col items-center justify-between gap-2.5 rounded-2xl border-2 border-frog-ink bg-frog-paper p-3.5 text-center shadow-frog-sm"
                  >
                    <div className="flex w-full items-center justify-end">
                      <Badge variant="lime" className="text-[10px]">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        {t("passport.claimedBadge")}
                      </Badge>
                    </div>

                    <div className="flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 border-dashed border-frog-forest bg-frog-lime/25 p-2">
                      {visit.kind === "sale" ? (
                        <Coffee
                          className="h-4 w-4 text-frog-forest"
                          aria-hidden="true"
                        />
                      ) : (
                        <Calendar
                          className="h-4 w-4 text-frog-forest"
                          aria-hidden="true"
                        />
                      )}
                      <span className="mt-1 font-mono text-[10px] font-bold uppercase text-frog-forest">
                        {shortDate}
                      </span>
                    </div>

                    <div className="w-full space-y-0.5">
                      <p className="truncate font-display text-sm font-bold text-frog-ink">
                        {visit.kind === "sale"
                          ? t("passport.saleVisitLabel")
                          : t("passport.workshopVisitLabel")}
                      </p>
                      <p className="truncate font-mono text-[11px] font-semibold text-frog-espresso">
                        {visit.title}
                        {visit.meta ? ` · ${visit.meta}` : ""}
                      </p>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={`open-slot-${index + 1}`}
                  className="flex flex-col items-center justify-between gap-2.5 rounded-2xl border-2 border-dashed border-frog-ink/30 bg-frog-paper/65 p-3.5 text-center"
                >
                  <div className="flex w-full items-center justify-end">
                    <Badge variant="outline" className="text-[10px]">
                      {t("passport.lockedBadge")}
                    </Badge>
                  </div>

                  <div className="flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 border-dashed border-frog-ink/25 bg-frog-cream p-2 text-frog-espresso">
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    <span className="mt-1 font-mono text-[10px] font-semibold uppercase">
                      {t("passport.slotLabel", { number: index + 1 })}
                    </span>
                  </div>

                  <div className="w-full space-y-0.5">
                    <p className="truncate font-display text-sm font-bold text-frog-ink/70">
                      {t("passport.slotLabel", { number: index + 1 })}
                    </p>
                    <p className="truncate font-mono text-[10px] text-frog-espresso">
                      {t("passport.scanHint")}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
