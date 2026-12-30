import { Suspense } from "react";
import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { PublicShell } from "@/components/layout/public-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { PublicEventsBrowser } from "@/features/events/public-events-browser";
import { getOptionalMemberSummary } from "@/lib/auth/session";
import { getPublicPublishedEvents } from "@/lib/events/server";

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
  const [events, member, rawLocale] = await Promise.all([
    getPublicPublishedEvents(),
    getOptionalMemberSummary(),
    getLocale(),
  ]);

  return (
    <PublicEventsBrowser
      events={events}
      locale={rawLocale === "en" ? "en" : "fr"}
      isMember={Boolean(member)}
    />
  );
}

function EventsSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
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

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Skeleton className="h-12 w-full rounded-xl bg-frog-sage/35 sm:w-72" />
        <div className="flex gap-2">
          <Skeleton className="h-10 w-24 rounded-full bg-frog-sage/35" />
          <Skeleton className="h-10 w-24 rounded-full bg-frog-sage/35" />
          <Skeleton className="h-10 w-24 rounded-full bg-frog-sage/35" />
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="space-y-4 rounded-2xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog-sm"
          >
            <Skeleton className="h-36 rounded-xl bg-frog-sage/35" />
            <Skeleton className="h-6 w-40 bg-frog-sage/45" />
            <Skeleton className="h-4 w-full bg-frog-sage/30" />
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
