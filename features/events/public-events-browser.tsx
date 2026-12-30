"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar as CalendarIcon,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Disc3,
  LayoutList,
  QrCode,
  Sparkles,
  Ticket,
  Users,
  Volume2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  ConceptVisualFrame,
  PerforatedDivider,
} from "@/components/brand/analog-motifs";
import { FrogLogo } from "@/components/brand/frog-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { PublicEventSummary } from "@/lib/events/server";
import {
  CASA_TIMEZONE,
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
} from "@/lib/format";
import { cn } from "@/lib/utils";

type EventsViewMode = "list" | "calendar";
type EventsPriceFilter = "all" | "free" | "paid";

export interface PublicEventsBrowserProps {
  events: PublicEventSummary[];
  locale: "fr" | "en";
  isMember: boolean;
}

interface CasablancaDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  monthKey: string; // YYYY-MM
  dayKey: string; // YYYY-MM-DD
}

function getCasablancaDateParts(isoString: string): CasablancaDateParts {
  const date = new Date(isoString);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: CASA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = Number(parts.find((p) => p.type === "year")?.value ?? "2026");
  const month = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const day = Number(parts.find((p) => p.type === "day")?.value ?? "1");

  const monthPadded = String(month).padStart(2, "0");
  const dayPadded = String(day).padStart(2, "0");

  return {
    year,
    month,
    day,
    monthKey: `${year}-${monthPadded}`,
    dayKey: `${year}-${monthPadded}-${dayPadded}`,
  };
}

function formatMonthHeading(
  year: number,
  month: number,
  locale: "fr" | "en",
): string {
  const anchor = new Date(Date.UTC(year, month - 1, 15, 12, 0, 0));
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-MA" : "en-GB", {
    month: "long",
    year: "numeric",
    timeZone: CASA_TIMEZONE,
  }).format(anchor);
}

function getWeekdayHeaders(locale: "fr" | "en"): string[] {
  // 2026-01-05 is a Monday
  const labels: string[] = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const anchor = new Date(Date.UTC(2026, 0, 5 + offset, 12, 0, 0));
    labels.push(
      new Intl.DateTimeFormat(locale === "fr" ? "fr-MA" : "en-GB", {
        weekday: "narrow",
        timeZone: CASA_TIMEZONE,
      }).format(anchor),
    );
  }
  return labels;
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split("-");
  const year = Number(yStr) || 2026;
  const month = (Number(mStr) || 1) - 1 + delta;
  const shifted = new Date(Date.UTC(year, month, 15, 12, 0, 0));
  const nextYear = shifted.getUTCFullYear();
  const nextMonth = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  return `${nextYear}-${nextMonth}`;
}

export function PublicEventsBrowser({
  events,
  locale,
  isMember,
}: PublicEventsBrowserProps) {
  const t = useTranslations("events");
  const [viewMode, setViewMode] = useState<EventsViewMode>("list");
  const [priceFilter, setPriceFilter] = useState<EventsPriceFilter>("all");

  const filteredEvents = useMemo(() => {
    if (priceFilter === "free") {
      return events.filter((event) => event.priceCentimes === 0);
    }
    if (priceFilter === "paid") {
      return events.filter((event) => event.priceCentimes > 0);
    }
    return events;
  }, [events, priceFilter]);

  const initialMonthKey = useMemo(() => {
    const first = filteredEvents[0] ?? events[0];
    return first ? getCasablancaDateParts(first.startsAt).monthKey : null;
  }, [events, filteredEvents]);

  const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(
    initialMonthKey,
  );

  const activeMonthKey = selectedMonthKey ?? initialMonthKey;

  const eventsByDay = useMemo(() => {
    const map = new Map<string, PublicEventSummary[]>();
    for (const event of filteredEvents) {
      const { dayKey } = getCasablancaDateParts(event.startsAt);
      const list = map.get(dayKey);
      if (list) {
        list.push(event);
      } else {
        map.set(dayKey, [event]);
      }
    }
    return map;
  }, [filteredEvents]);

  const activeMonthEvents = useMemo(() => {
    if (!activeMonthKey) {
      return [];
    }
    return filteredEvents.filter(
      (event) => getCasablancaDateParts(event.startsAt).monthKey === activeMonthKey,
    );
  }, [activeMonthKey, filteredEvents]);

  const calendarCells = useMemo(() => {
    if (!activeMonthKey) {
      return [];
    }
    const [yStr, mStr] = activeMonthKey.split("-");
    const year = Number(yStr) || 2026;
    const month = Number(mStr) || 1;
    const firstWeekdaySun0 = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const leadingBlanks = (firstWeekdaySun0 + 6) % 7; // Monday = 0
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

    const cells: Array<{
      day: number | null;
      dayKey: string | null;
      dayEvents: PublicEventSummary[];
    }> = [];

    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push({ day: null, dayKey: null, dayEvents: [] });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dayKey = `${activeMonthKey}-${String(day).padStart(2, "0")}`;
      cells.push({
        day,
        dayKey,
        dayEvents: eventsByDay.get(dayKey) ?? [],
      });
    }

    return cells;
  }, [activeMonthKey, eventsByDay]);

  const weekdayHeaders = useMemo(() => getWeekdayHeaders(locale), [locale]);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      {/* Editorial Header Card */}
      <section className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-frog-ink bg-frog-forest px-5 py-2.5 text-frog-cream sm:px-6">
          <span className="inline-flex min-w-0 items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em]">
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-frog-lime"
              aria-hidden="true"
            />
            <span className="truncate">{t("header.locationStrip")}</span>
          </span>
          <Badge variant="lime" className="shrink-0 font-mono text-[10px]">
            {t("header.liveTag")}
          </Badge>
        </div>

        <div className="flex flex-col gap-6 p-5 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="hidden shrink-0 rounded-xl border-2 border-frog-ink bg-frog-cream p-2.5 shadow-frog-sm sm:block">
              <FrogLogo variant="stacked" size="sm" />
            </div>
            <div className="min-w-0 space-y-2">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-frog-espresso">
                {t("header.eyebrow")}
              </p>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-frog-ink sm:text-4xl">
                {t("header.title")}
              </h1>
              <p className="max-w-2xl text-sm text-frog-ink/80 sm:text-base">
                {t("header.subtitle")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isMember ? (
              <Button asChild variant="lime" size="default">
                <Link href="/club/bookings">
                  <Ticket className="h-4 w-4" aria-hidden="true" />
                  {t("header.myBookingsCta")}
                </Link>
              </Button>
            ) : (
              <Button asChild variant="lime" size="default">
                <Link href="/register">
                  {t("header.joinClubCta")}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* View Mode Switcher (List View | Calendar) + Price Filter Pills */}
      <section
        aria-label={t("views.ariaLabel")}
        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div
          role="group"
          aria-label={t("views.ariaLabel")}
          className="inline-grid w-full grid-cols-2 rounded-xl border-2 border-frog-ink bg-frog-paper p-1 shadow-frog-sm sm:w-auto sm:min-w-[280px]"
        >
          <button
            type="button"
            aria-pressed={viewMode === "list"}
            onClick={() => setViewMode("list")}
            className={cn(
              "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3.5 py-2 font-mono text-xs font-bold uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest",
              viewMode === "list"
                ? "border-2 border-frog-ink bg-frog-lime text-frog-ink shadow-frog-sm"
                : "border-2 border-transparent text-frog-espresso hover:text-frog-ink",
            )}
          >
            <LayoutList className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t("views.list")}</span>
          </button>

          <button
            type="button"
            aria-pressed={viewMode === "calendar"}
            onClick={() => setViewMode("calendar")}
            className={cn(
              "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3.5 py-2 font-mono text-xs font-bold uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest",
              viewMode === "calendar"
                ? "border-2 border-frog-ink bg-frog-lime text-frog-ink shadow-frog-sm"
                : "border-2 border-transparent text-frog-espresso hover:text-frog-ink",
            )}
          >
            <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t("views.calendar")}</span>
          </button>
        </div>

        <div
          role="group"
          aria-label={t("filters.ariaLabel")}
          className="scrollbar-none flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
        >
          <FilterPill
            active={priceFilter === "all"}
            onClick={() => setPriceFilter("all")}
          >
            {t("filters.all", { count: events.length })}
          </FilterPill>
          <FilterPill
            active={priceFilter === "free"}
            onClick={() => setPriceFilter("free")}
          >
            {t("filters.free")}
          </FilterPill>
          <FilterPill
            active={priceFilter === "paid"}
            onClick={() => setPriceFilter("paid")}
          >
            {t("filters.paid")}
          </FilterPill>
        </div>
      </section>

      {/* Main Content: Empty State vs List View vs Calendar View */}
      {events.length === 0 ? (
        <section
          aria-labelledby="events-empty-heading"
          className="rounded-2xl border-2 border-frog-ink bg-frog-paper p-6 shadow-frog sm:p-10"
        >
          <div className="mx-auto flex max-w-2xl flex-col items-start gap-5">
            <Badge variant="lime" className="font-mono text-xs uppercase">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {t("empty.badge")}
            </Badge>

            <div className="space-y-3">
              <h2
                id="events-empty-heading"
                className="font-display text-2xl font-extrabold text-frog-ink sm:text-3xl"
              >
                {t("empty.title")}
              </h2>
              <p className="text-sm leading-relaxed text-frog-ink/80 sm:text-base">
                {t("empty.body")}
              </p>
              <p className="rounded-lg border-2 border-dashed border-frog-ink/30 bg-frog-cream px-3.5 py-2.5 font-mono text-xs text-frog-espresso">
                {t("empty.noteD006")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {isMember ? (
                <Button asChild variant="lime" size="lg">
                  <Link href="/club/bookings">
                    <Ticket className="h-4 w-4" aria-hidden="true" />
                    {t("empty.ctaBookings")}
                  </Link>
                </Button>
              ) : (
                <Button asChild variant="lime" size="lg">
                  <Link href="/register">
                    {t("empty.ctaRegister")}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              )}
              <Button asChild variant="outline" size="lg">
                <Link href="/menu">{t("empty.ctaMenu")}</Link>
              </Button>
            </div>
          </div>
        </section>
      ) : filteredEvents.length === 0 ? (
        <section
          aria-live="polite"
          className="rounded-2xl border-2 border-frog-ink bg-frog-paper p-6 text-center shadow-frog sm:p-10"
        >
          <div className="mx-auto max-w-md space-y-4">
            <h2 className="font-display text-xl font-bold text-frog-ink sm:text-2xl">
              {t("calendar.emptyMonth")}
            </h2>
            <Button
              type="button"
              variant="lime"
              onClick={() => setPriceFilter("all")}
            >
              {t("filters.all", { count: events.length })}
            </Button>
          </div>
        </section>
      ) : viewMode === "list" ? (
        <section aria-label={t("header.title")}>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredEvents.map((event) =>
              event.priceCentimes === 0 ? (
                <FreeSessionCard key={event.id} event={event} locale={locale} />
              ) : (
                <PaidWorkshopCard key={event.id} event={event} locale={locale} />
              ),
            )}
          </div>
        </section>
      ) : (
        <section
          aria-labelledby="events-calendar-heading"
          className="space-y-6 rounded-2xl border-2 border-frog-ink bg-frog-paper p-4 shadow-frog sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-frog-ink pb-4">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-frog-espresso">
                {t("card.timezoneNote")}
              </p>
              <h2
                id="events-calendar-heading"
                className="font-display text-xl font-extrabold text-frog-ink sm:text-2xl"
              >
                {activeMonthKey
                  ? formatMonthHeading(
                      Number(activeMonthKey.split("-")[0]),
                      Number(activeMonthKey.split("-")[1]),
                      locale,
                    )
                  : t("calendar.title")}
              </h2>
            </div>

            {activeMonthKey ? (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={(() => {
                    const prev = shiftMonthKey(activeMonthKey, -1);
                    const [py, pm] = prev.split("-");
                    return formatMonthHeading(Number(py), Number(pm), locale);
                  })()}
                  onClick={() =>
                    setSelectedMonthKey(shiftMonthKey(activeMonthKey, -1))
                  }
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={(() => {
                    const next = shiftMonthKey(activeMonthKey, 1);
                    const [ny, nm] = next.split("-");
                    return formatMonthHeading(Number(ny), Number(nm), locale);
                  })()}
                  onClick={() =>
                    setSelectedMonthKey(shiftMonthKey(activeMonthKey, 1))
                  }
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            ) : null}
          </div>

          {/* 7-column Casablanca Month Grid */}
          <div className="space-y-2">
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {weekdayHeaders.map((dayName, idx) => (
                <div
                  key={`${dayName}-${idx}`}
                  className="py-1 text-center font-mono text-[11px] font-bold uppercase text-frog-espresso"
                >
                  {dayName}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {calendarCells.map((cell, index) => {
                if (cell.day === null || cell.dayKey === null) {
                  return (
                    <div
                      key={`blank-${index}`}
                      aria-hidden="true"
                      className="min-h-11 rounded-lg border border-transparent sm:min-h-16"
                    />
                  );
                }

                const hasEvents = cell.dayEvents.length > 0;
                const firstEvent = cell.dayEvents[0];

                return (
                  <div
                    key={cell.dayKey}
                    className={cn(
                      "flex min-h-11 flex-col justify-between rounded-lg border-2 p-1.5 sm:min-h-16 sm:p-2",
                      hasEvents
                        ? "border-frog-ink bg-frog-lime/45 shadow-frog-sm"
                        : "border-frog-ink/15 bg-frog-cream/60",
                    )}
                  >
                    <span className="font-mono text-xs font-bold tabular-nums text-frog-ink">
                      {cell.day}
                    </span>

                    {hasEvents && firstEvent ? (
                      <Link
                        href={`/events/${firstEvent.slug}`}
                        className="mt-1 inline-flex items-center justify-center rounded border border-frog-ink bg-frog-forest px-1 py-0.5 font-mono text-[10px] font-bold text-frog-lime hover:bg-frog-ink"
                      >
                        <span className="sm:hidden">{cell.dayEvents.length}</span>
                        <span className="hidden sm:inline">
                          {t("calendar.eventsOnDay", {
                            count: cell.dayEvents.length,
                          })}
                        </span>
                      </Link>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Month Agenda List */}
          {activeMonthEvents.length === 0 ? (
            <div className="rounded-xl border-2 border-dashed border-frog-ink/30 bg-frog-cream p-5 text-center">
              <p className="font-mono text-xs font-semibold text-frog-espresso">
                {t("calendar.emptyMonth")}
              </p>
            </div>
          ) : (
            <div className="space-y-3 border-t-2 border-frog-ink pt-4">
              {activeMonthEvents.map((event) => {
                const title = locale === "en" ? event.titleEn : event.titleFr;
                const isFree = event.priceCentimes === 0;
                const dateLabel = formatCasablancaDate(event.startsAt, locale);
                const startTime = formatCasablancaTime(event.startsAt, locale);
                const endTime = formatCasablancaTime(event.endsAt, locale);

                return (
                  <div
                    key={event.id}
                    className="flex flex-col gap-3 rounded-xl border-2 border-frog-ink bg-frog-cream p-4 shadow-frog-sm sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                        <Badge variant={isFree ? "lime" : "default"}>
                          {isFree
                            ? t("card.freeBadge")
                            : formatMad(event.priceCentimes, { locale })}
                        </Badge>
                        <span className="font-semibold text-frog-espresso">
                          {dateLabel} · {startTime} – {endTime}
                        </span>
                      </div>
                      <h3 className="font-display text-lg font-extrabold text-frog-ink">
                        {title}
                      </h3>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Badge
                        variant={event.isFull ? "destructive" : "outline"}
                        className="font-mono text-[11px]"
                      >
                        {event.isFull
                          ? t("card.fullBadge")
                          : t("card.seatsLeft", {
                              remaining: event.remainingSeats,
                              capacity: event.capacity,
                            })}
                      </Badge>
                      <Button
                        asChild
                        variant={event.isFull ? "outline" : "lime"}
                        size="sm"
                      >
                        <Link href={`/events/${event.slug}`}>
                          {isFree ? t("card.claimSpot") : t("card.bookNow")}
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Bottom Club Notice Card (<aside>, never <article> per E2E invariant) */}
      <aside
        aria-label={t("notice.title")}
        className="rounded-2xl border-2 border-frog-ink bg-frog-cream p-5 shadow-frog-sm sm:p-6"
      >
        <div className="flex items-start gap-3.5">
          <span
            aria-hidden="true"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-frog-ink bg-frog-paper text-frog-forest shadow-frog-sm"
          >
            <Volume2 className="h-5 w-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-frog-espresso">
              {t("notice.eyebrow")}
            </p>
            <h2 className="font-display text-base font-bold text-frog-ink">
              {t("notice.title")}
            </h2>
            <p className="text-sm leading-relaxed text-frog-espresso">
              {t("notice.body")}
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}

function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-4 py-1.5 font-mono text-xs font-semibold uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest focus-visible:ring-offset-2",
        active
          ? "border-frog-ink bg-frog-forest text-frog-cream shadow-frog-sm"
          : "border-frog-ink/35 bg-frog-cream text-frog-ink hover:border-frog-ink hover:bg-frog-sage/30",
      )}
    >
      {children}
    </button>
  );
}

function PaidWorkshopCard({
  event,
  locale,
}: {
  event: PublicEventSummary;
  locale: "fr" | "en";
}) {
  const t = useTranslations("events");
  const title = locale === "en" ? event.titleEn : event.titleFr;
  const description =
    locale === "en" ? event.descriptionEn : event.descriptionFr;
  const dateLabel = formatCasablancaDate(event.startsAt, locale);
  const startTime = formatCasablancaTime(event.startsAt, locale);
  const endTime = formatCasablancaTime(event.endsAt, locale);
  const imageSrc = event.imagePath?.trim() || null;

  return (
    <article className="flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog transition-transform hover:-translate-y-0.5">
      <div>
        <div className="p-4 pb-0">
          {imageSrc ? (
            <div className="relative h-44 overflow-hidden rounded-xl border-2 border-frog-ink bg-frog-cream">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageSrc}
                alt={title}
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 z-10 flex h-full flex-col justify-between bg-gradient-to-t from-frog-ink/55 via-transparent to-frog-ink/25 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <Badge variant="outline">{t("card.workshopSession")}</Badge>
                  {event.isFull ? (
                    <Badge variant="destructive">{t("card.fullBadge")}</Badge>
                  ) : (
                    <Badge variant="lime">
                      {t("card.seatsLeft", {
                        remaining: event.remainingSeats,
                        capacity: event.capacity,
                      })}
                    </Badge>
                  )}
                </div>
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-frog-ink bg-frog-forest/95 px-2.5 py-1 font-mono text-[11px] font-semibold text-frog-cream">
                    <CalendarIcon
                      className="h-3 w-3 text-frog-lime"
                      aria-hidden="true"
                    />
                    {dateLabel}
                  </span>
                  <span className="rounded-md border-2 border-frog-ink bg-frog-lime px-2.5 py-0.5 font-mono text-xs font-extrabold text-frog-ink tabular-nums">
                    {formatMad(event.priceCentimes, { locale })}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <ConceptVisualFrame
              conceptLabel={t("card.conceptVisual")}
              tone="sage"
              compact
              icon={<CalendarIcon className="h-5 w-5" aria-hidden="true" />}
              topLeftSlot={
                <Badge variant="outline">{t("card.workshopSession")}</Badge>
              }
              topRightSlot={
                event.isFull ? (
                  <Badge variant="destructive">{t("card.fullBadge")}</Badge>
                ) : (
                  <Badge variant="lime">
                    <Users className="h-3 w-3" aria-hidden="true" />
                    {t("card.seatsLeft", {
                      remaining: event.remainingSeats,
                      capacity: event.capacity,
                    })}
                  </Badge>
                )
              }
              bottomLeftSlot={
                <span className="inline-flex items-center gap-1.5 rounded-md border border-frog-ink bg-frog-forest px-2 py-0.5 font-mono text-[11px] font-semibold text-frog-cream">
                  <Clock className="h-3 w-3 text-frog-lime" aria-hidden="true" />
                  {dateLabel} · {startTime} – {endTime}
                </span>
              }
              bottomRightSlot={
                <span className="rounded-md border-2 border-frog-ink bg-frog-lime px-2.5 py-0.5 font-mono text-xs font-extrabold text-frog-ink tabular-nums">
                  {formatMad(event.priceCentimes, { locale })}
                </span>
              }
            />
          )}
        </div>

        <div className="space-y-2.5 p-5">
          <h2 className="font-display text-xl font-extrabold leading-snug text-frog-ink">
            {title}
          </h2>
          {description ? (
            <p className="line-clamp-3 text-sm leading-relaxed text-frog-espresso">
              {description}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-3 border-t-2 border-dashed border-frog-ink/25 bg-frog-cream/70 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-frog-espresso">
          <span>{t("card.timezoneNote")}</span>
          <span>{t("card.payAtCounter")}</span>
        </div>
        <Button
          asChild
          variant={event.isFull ? "outline" : "default"}
          size="default"
          className="w-full"
        >
          <Link href={`/events/${event.slug}`}>
            <span>{t("card.bookNow")}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </article>
  );
}

function FreeSessionCard({
  event,
  locale,
}: {
  event: PublicEventSummary;
  locale: "fr" | "en";
}) {
  const t = useTranslations("events");
  const title = locale === "en" ? event.titleEn : event.titleFr;
  const description =
    locale === "en" ? event.descriptionEn : event.descriptionFr;
  const dateLabel = formatCasablancaDate(event.startsAt, locale);
  const startTime = formatCasablancaTime(event.startsAt, locale);
  const endTime = formatCasablancaTime(event.endsAt, locale);

  return (
    <article className="flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-forest text-frog-cream shadow-frog transition-transform hover:-translate-y-0.5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5">
          <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-frog-lime">
            <Disc3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t("card.listeningSession")}</span>
          </span>
          <Badge variant="lime" className="font-mono text-xs uppercase">
            {t("card.freeBadge")}
          </Badge>
        </div>

        {event.imagePath?.trim() ? (
          <div className="px-5 pt-4">
            <div className="h-40 overflow-hidden rounded-xl border-2 border-frog-ink bg-frog-ink/30">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={event.imagePath.trim()}
                alt={title}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        ) : null}

        <div className="space-y-3 p-5 pb-3">
          <h2 className="font-display text-xl font-extrabold leading-snug text-frog-cream sm:text-2xl">
            {title}
          </h2>
          {description ? (
            <p className="line-clamp-3 text-sm leading-relaxed text-frog-cream/85">
              {description}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-frog-cream/25 bg-frog-ink/40 px-2.5 py-1 font-mono text-[11px] font-semibold text-frog-cream">
              <Clock className="h-3 w-3 text-frog-lime" aria-hidden="true" />
              {dateLabel} · {startTime} – {endTime}
            </span>
            <span className="font-mono text-[11px] text-frog-sage">
              {t("card.timezoneNote")}
            </span>
          </div>
        </div>
      </div>

      <div>
        <PerforatedDivider
          notchClassName="bg-frog-cream"
          lineClassName="border-frog-cream/30"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-5 pt-2">
          <div className="min-w-0">
            {event.isFull ? (
              <Badge variant="destructive" className="font-mono text-[11px]">
                {t("card.fullBadge")}
              </Badge>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-frog-sage">
                <Users className="h-3.5 w-3.5 text-frog-lime" aria-hidden="true" />
                {t("card.seatsLeft", {
                  remaining: event.remainingSeats,
                  capacity: event.capacity,
                })}
              </span>
            )}
          </div>

          <Button
            asChild
            variant={event.isFull ? "outline" : "lime"}
            size="default"
          >
            <Link href={`/events/${event.slug}`}>
              <span>{t("card.claimSpot")}</span>
              <QrCode className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </article>
  );
}
