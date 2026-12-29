import { Suspense } from "react";
import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { PublicShell } from "@/components/layout/public-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { PublicMerchCatalog } from "@/features/merch/public-merch-catalog";
import { getOptionalMemberSummary } from "@/lib/auth/session";
import { getPublicMerchSnapshot } from "@/lib/merch/server";

export const metadata: Metadata = {
  title: "Merchandise — FROG Coffee Club · Gauthier, Casablanca",
  description:
    "Découvrez la vitrine merchandise publiée par FROG Coffee Club à Gauthier, Casablanca : pièces disponibles au comptoir et avantages membres.",
  openGraph: {
    title: "Merchandise — FROG Coffee Club",
    description:
      "Vitrine merchandise FROG Coffee Club au comptoir de Gauthier, Casablanca.",
    type: "website",
    locale: "fr_MA",
  },
};

async function PublicMerchStream() {
  const [snapshot, rawLocale, member] = await Promise.all([
    getPublicMerchSnapshot(),
    getLocale(),
    getOptionalMemberSummary(),
  ]);

  return (
    <PublicMerchCatalog
      snapshot={snapshot}
      locale={rawLocale === "en" ? "en" : "fr"}
      member={member}
    />
  );
}

function MerchSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog">
        <div className="border-b-2 border-frog-ink bg-frog-forest px-6 py-3">
          <Skeleton className="h-3.5 w-52 bg-frog-cream/25" />
        </div>
        <div className="space-y-4 p-5 sm:p-8">
          <div className="flex items-start gap-4">
            <Skeleton className="h-12 w-12 rounded-md bg-frog-sage/40" />
            <div className="space-y-2">
              <Skeleton className="h-5 w-36 bg-frog-lime/50" />
              <Skeleton className="h-9 w-64 bg-frog-sage/45" />
              <Skeleton className="h-4 w-96 max-w-full bg-frog-sage/30" />
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border-2 border-frog-ink bg-frog-cream p-5 shadow-frog-sm sm:p-6">
        <Skeleton className="h-5 w-40 bg-frog-sage/40" />
        <Skeleton className="mt-3 h-6 w-80 max-w-full bg-frog-sage/45" />
        <Skeleton className="mt-2 h-4 w-96 max-w-full bg-frog-sage/30" />
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="space-y-4 rounded-2xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-5 w-28 bg-frog-sage/40" />
              <Skeleton className="h-6 w-20 bg-frog-lime/45" />
            </div>
            <Skeleton className="h-6 w-44 bg-frog-sage/45" />
            <Skeleton className="h-4 w-full bg-frog-sage/30" />
            <Skeleton className="h-4 w-2/3 bg-frog-sage/25" />
            <div className="flex gap-2 pt-2">
              <Skeleton className="h-10 w-14 rounded-lg bg-frog-sage/35" />
              <Skeleton className="h-10 w-14 rounded-lg bg-frog-sage/35" />
              <Skeleton className="h-10 w-14 rounded-lg bg-frog-sage/35" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function PublicMerchPage() {
  return (
    <PublicShell>
      <Suspense fallback={<MerchSkeleton />}>
        <PublicMerchStream />
      </Suspense>
    </PublicShell>
  );
}
