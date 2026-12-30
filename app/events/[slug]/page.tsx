import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Clock,
  CreditCard,
  MapPin,
  Users,
} from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { FrogLogo } from "@/components/brand/frog-logo";
import { PerforatedDivider } from "@/components/brand/analog-motifs";
import { PublicShell } from "@/components/layout/public-shell";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EventReserveCard } from "@/features/events/event-reserve-card";
import { getOptionalMemberSummary } from "@/lib/auth/session";
import { getPublicEventBySlug } from "@/lib/events/server";
import {
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
} from "@/lib/format";

interface EventDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: EventDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const event = await getPublicEventBySlug(slug);
  if (!event) {
    return {
      title: "Atelier introuvable — FROG Coffee Club",
    };
  }

  return {
    title: `${event.titleFr} — FROG Coffee Club · Gauthier, Casablanca`,
    description: event.descriptionFr || event.titleFr,
  };
}

async function EventDetailStream({ slug }: { slug: string }) {
  const [event, member, rawLocale, t] = await Promise.all([
    getPublicEventBySlug(slug),
    getOptionalMemberSummary(),
    getLocale(),
    getTranslations("events.detail"),
  ]);

  if (!event) {
    notFound();
  }

  const locale = rawLocale === "en" ? "en" : "fr";
  const title = locale === "en" ? event.titleEn : event.titleFr;
  const description =
    locale === "en" ? event.descriptionEn : event.descriptionFr;
  const isFree = event.priceCentimes === 0;
  const dateLabel = formatCasablancaDate(event.startsAt, locale);
  const startTime = formatCasablancaTime(event.startsAt, locale);
  const endTime = formatCasablancaTime(event.endsAt, locale);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <Link
        href="/events"
        className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-frog-ink hover:text-frog-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest rounded-md"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t("backToEvents")}
      </Link>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Workshop Details */}
        <article className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-frog-ink bg-frog-forest px-5 py-4 text-frog-cream">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-frog-lime">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              {t("locationBadge")}
            </span>
            <FrogLogo variant="icon" surface="dark" size="sm" />
          </div>

          {event.imagePath ? (
            <div className="border-b-2 border-frog-ink bg-frog-cream">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={event.imagePath}
                alt={title}
                className="h-56 w-full object-cover sm:h-72"
              />
            </div>
          ) : null}

          <div className="space-y-6 p-5 sm:p-8">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {isFree ? (
                  <Badge variant="lime" className="font-mono text-xs uppercase">
                    {t("freeBadge")}
                  </Badge>
                ) : (
                  <Badge variant="default" className="font-mono text-xs">
                    {formatMad(event.priceCentimes, { locale })}
                  </Badge>
                )}

                {event.isFull ? (
                  <Badge
                    variant="destructive"
                    className="font-mono text-xs uppercase"
                  >
                    {t("fullBadge")}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="font-mono text-xs">
                    <Users className="h-3 w-3" aria-hidden="true" />
                    {t("seatsAvailable", {
                      remaining: event.remainingSeats,
                      capacity: event.capacity,
                    })}
                  </Badge>
                )}
              </div>

              <h1 className="font-display text-2xl font-extrabold tracking-tight text-frog-ink sm:text-4xl">
                {title}
              </h1>
            </div>

            {/* Key Facts Grid */}
            <dl className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border-2 border-frog-ink/20 bg-frog-cream p-3.5">
                <dt className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-frog-espresso">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("dateLabel")}
                </dt>
                <dd className="mt-1 font-display text-base font-bold text-frog-ink">
                  {dateLabel}
                </dd>
              </div>

              <div className="rounded-xl border-2 border-frog-ink/20 bg-frog-cream p-3.5">
                <dt className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-frog-espresso">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("timeLabel")}
                </dt>
                <dd className="mt-1 font-mono text-base font-bold text-frog-ink">
                  {startTime} – {endTime}
                </dd>
              </div>

              <div className="rounded-xl border-2 border-frog-ink/20 bg-frog-cream p-3.5">
                <dt className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-frog-espresso">
                  <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("priceLabel")}
                </dt>
                <dd className="mt-1 font-display text-base font-bold text-frog-ink">
                  {isFree
                    ? t("freeBadge")
                    : formatMad(event.priceCentimes, { locale })}
                </dd>
                <p className="mt-0.5 text-xs text-frog-espresso">
                  {isFree ? t("noOnlinePaymentNote") : t("payAtCounterNote")}
                </p>
              </div>

              <div className="rounded-xl border-2 border-frog-ink/20 bg-frog-cream p-3.5">
                <dt className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-frog-espresso">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("capacityLabel")}
                </dt>
                <dd className="mt-1 font-display text-base font-bold text-frog-ink">
                  {event.isFull
                    ? t("fullBadge")
                    : t("seatsAvailable", {
                        remaining: event.remainingSeats,
                        capacity: event.capacity,
                      })}
                </dd>
              </div>
            </dl>

            {/* Description */}
            {description ? (
              <>
                <PerforatedDivider notchClassName="bg-frog-cream" />
                <div className="space-y-2 pt-2">
                  <h2 className="font-mono text-xs font-semibold uppercase tracking-widest text-frog-espresso">
                    {t("aboutTitle")}
                  </h2>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-frog-ink/85 sm:text-base">
                    {description}
                  </p>
                </div>
              </>
            ) : null}
          </div>
        </article>

        {/* Right: Atomic Reservation & Digital Ticket Card */}
        <aside className="lg:col-span-5">
          <EventReserveCard event={event} member={member} locale={locale} />
        </aside>
      </div>
    </div>
  );
}

function EventDetailSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <Skeleton className="h-6 w-36 bg-frog-sage/40" />
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border-2 border-frog-ink bg-frog-paper p-6 shadow-frog lg:col-span-7">
          <Skeleton className="h-8 w-2/3 bg-frog-sage/50" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-20 rounded-xl bg-frog-sage/30" />
            <Skeleton className="h-20 rounded-xl bg-frog-sage/30" />
          </div>
          <Skeleton className="h-24 w-full bg-frog-sage/25" />
        </div>
        <div className="space-y-4 rounded-2xl border-2 border-frog-ink bg-frog-paper p-6 shadow-frog lg:col-span-5">
          <Skeleton className="h-6 w-48 bg-frog-sage/45" />
          <Skeleton className="h-14 w-full rounded-xl bg-frog-sage/30" />
          <Skeleton className="h-11 w-full rounded-md bg-frog-lime/40" />
        </div>
      </div>
    </div>
  );
}

export default async function EventDetailPage({
  params,
}: EventDetailPageProps) {
  const { slug } = await params;

  return (
    <PublicShell>
      <Suspense fallback={<EventDetailSkeleton />}>
        <EventDetailStream slug={slug} />
      </Suspense>
    </PublicShell>
  );
}
