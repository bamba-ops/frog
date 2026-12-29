import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  Clock,
  Sparkles,
  Ticket,
  Users,
} from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { FrogLogo } from "@/components/brand/frog-logo";
import { PublicShell } from "@/components/layout/public-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getOptionalMemberSummary } from "@/lib/auth/session";
import { getPublicPublishedEvents } from "@/lib/events/server";
import {
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
} from "@/lib/format";

export const metadata: Metadata = {
  title: "Ateliers & Sessions — FROG Coffee Club · Gauthier, Casablanca",
  description:
    "Découvrez les ateliers café, matcha, céramique et sessions vinyles publiés par FROG Coffee Club à Gauthier, Casablanca.",
  openGraph: {
    title: "Ateliers & Sessions — FROG Coffee Club",
    description:
      "Ateliers café, matcha, céramique & sessions vinyles à Gauthier, Casablanca.",
    type: "website",
    locale: "fr_MA",
  },
};

async function PublicEventsStream() {
  const [events, member, rawLocale, t] = await Promise.all([
    getPublicPublishedEvents(),
    getOptionalMemberSummary(),
    getLocale(),
    getTranslations("events"),
  ]);

  const locale = rawLocale === "en" ? "en" : "fr";

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      {/* Editorial Header Card (v2.1 neo-brutalist reference) */}
      <section className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-frog-ink bg-frog-forest px-5 py-2.5 text-frog-cream">
          <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em]">
            <span
              className="h-2 w-2 rounded-full bg-frog-lime"
              aria-hidden="true"
            />
            {t("header.locationStrip")}
          </span>
          <Badge variant="lime" className="font-mono text-[10px] uppercase">
            {t("header.liveTag")}
          </Badge>
        </div>

        <div className="flex flex-col gap-6 p-5 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="hidden shrink-0 rounded-xl border-2 border-frog-ink bg-frog-cream p-2.5 shadow-frog-sm sm:block">
              <FrogLogo variant="stacked" size="sm" />
            </div>
            <div className="space-y-2">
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
            {member ? (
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

      {/* Published Events Grid or Editorial Empty State */}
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
              {member ? (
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
      ) : (
        <section aria-label={t("header.title")}>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => {
              const title = locale === "en" ? event.titleEn : event.titleFr;
              const description =
                locale === "en" ? event.descriptionEn : event.descriptionFr;
              const isFree = event.priceCentimes === 0;
              const dateLabel = formatCasablancaDate(event.startsAt, locale);
              const startTime = formatCasablancaTime(event.startsAt, locale);
              const endTime = formatCasablancaTime(event.endsAt, locale);

              return (
                <article
                  key={event.id}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog transition-transform hover:-translate-y-0.5"
                >
                  <div>
                    {/* Top Forest Strip */}
                    <div className="flex items-center justify-between gap-2 border-b-2 border-frog-ink bg-frog-forest px-4 py-3 text-frog-cream">
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold">
                        <Calendar className="h-3.5 w-3.5 text-frog-lime" aria-hidden="true" />
                        {dateLabel}
                      </span>
                      {isFree ? (
                        <Badge variant="lime" className="font-mono text-xs uppercase">
                          {t("card.freeBadge")}
                        </Badge>
                      ) : (
                        <span className="rounded border border-frog-lime/40 bg-frog-ink/40 px-2 py-0.5 font-mono text-xs font-bold text-frog-lime">
                          {formatMad(event.priceCentimes, { locale })}
                        </span>
                      )}
                    </div>

                    {/* Body */}
                    <div className="space-y-4 p-5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-frog-ink/25 bg-frog-cream px-2 py-0.5 font-mono text-[11px] font-semibold text-frog-espresso">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {startTime} – {endTime}
                        </span>
                        {event.isFull ? (
                          <Badge variant="destructive" className="font-mono text-[11px] uppercase">
                            {t("card.fullBadge")}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="font-mono text-[11px]">
                            <Users className="h-3 w-3" aria-hidden="true" />
                            {t("card.seatsLeft", {
                              remaining: event.remainingSeats,
                              capacity: event.capacity,
                            })}
                          </Badge>
                        )}
                      </div>

                      <div className="space-y-2">
                        <h2 className="font-display text-xl font-extrabold leading-snug text-frog-ink">
                          {title}
                        </h2>
                        {description ? (
                          <p className="line-clamp-3 text-sm leading-relaxed text-frog-ink/80">
                            {description}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="space-y-3 border-t-2 border-dashed border-frog-ink/25 bg-frog-cream/60 px-5 py-4">
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-frog-espresso">
                      <span>{t("card.timezoneNote")}</span>
                      {!isFree ? <span>{t("card.payAtCounter")}</span> : null}
                    </div>
                    <Button
                      asChild
                      variant={event.isFull ? "outline" : "lime"}
                      size="default"
                      className="w-full"
                    >
                      <Link href={`/events/${event.slug}`}>
                        <span>{t("card.viewDetails")}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function EventsSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog">
        <div className="border-b-2 border-frog-ink bg-frog-forest px-5 py-3">
          <Skeleton className="h-3.5 w-52 bg-frog-cream/25" />
        </div>
        <div className="space-y-4 p-5 sm:p-8">
          <Skeleton className="h-3 w-32 bg-frog-sage/40" />
          <Skeleton className="h-9 w-64 bg-frog-sage/50" />
          <Skeleton className="h-4 w-96 max-w-full bg-frog-sage/35" />
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="space-y-4 rounded-2xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog-sm"
          >
            <Skeleton className="h-6 w-40 bg-frog-sage/45" />
            <Skeleton className="h-4 w-full bg-frog-sage/30" />
            <Skeleton className="h-4 w-2/3 bg-frog-sage/25" />
            <Skeleton className="h-10 w-full rounded-md bg-frog-lime/40" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function PublicEventsPage() {
  return (
    <PublicShell>
      <Suspense fallback={<EventsSkeleton />}>
        <PublicEventsStream />
      </Suspense>
    </PublicShell>
  );
}
