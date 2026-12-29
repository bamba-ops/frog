import { Suspense } from "react";
import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { PublicShell } from "@/components/layout/public-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { PublicMenuBrowser } from "@/features/menu/public-menu-browser";
import { getPublicMenuSnapshot } from "@/lib/catalog/public";

export const metadata: Metadata = {
  title: "Menu Digital — FROG Coffee Club · Gauthier, Casablanca",
  description:
    "Découvrez la carte publiée et tarifée de FROG Coffee Club à Gauthier, Casablanca : cafés classiques, spécialités glacées, signatures FROG, matcha, sandwiches, bowls, gaufres et pâtisseries.",
  openGraph: {
    title: "Menu Digital — FROG Coffee Club",
    description:
      "Cafés de spécialité, signatures FROG, matcha & eats au comptoir de Gauthier, Casablanca.",
    type: "website",
    locale: "fr_MA",
  },
};

async function PublicMenuStream() {
  const [snapshot, locale] = await Promise.all([
    getPublicMenuSnapshot(),
    getLocale(),
  ]);

  return (
    <PublicMenuBrowser
      snapshot={snapshot}
      locale={locale === "en" ? "en" : "fr"}
    />
  );
}

function MenuSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog">
        <div className="border-b-2 border-frog-ink bg-frog-forest px-6 py-3">
          <Skeleton className="h-3.5 w-48 bg-frog-cream/25" />
        </div>
        <div className="space-y-6 p-5 sm:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex items-start gap-4">
              <Skeleton className="h-12 w-12 rounded-md bg-frog-sage/40" />
              <div className="space-y-2">
                <Skeleton className="h-3 w-36 bg-frog-sage/35" />
                <Skeleton className="h-9 w-56 bg-frog-sage/45" />
                <Skeleton className="h-4 w-80 max-w-full bg-frog-sage/30" />
              </div>
            </div>
            <Skeleton className="h-11 w-full rounded-lg bg-frog-sage/35 lg:max-w-sm" />
          </div>

          <div className="flex flex-wrap gap-2">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <Skeleton
                key={idx}
                className="h-10 w-28 rounded-full bg-frog-sage/35"
              />
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-5">
        <Skeleton className="h-8 w-52 bg-frog-sage/45" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className="space-y-4 rounded-xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <Skeleton className="h-6 w-36 bg-frog-sage/45" />
                <Skeleton className="h-7 w-16 rounded-md bg-frog-sage/40" />
              </div>
              <Skeleton className="h-4 w-full bg-frog-sage/30" />
              <Skeleton className="h-4 w-2/3 bg-frog-sage/25" />
              <div className="flex gap-2 pt-2">
                <Skeleton className="h-5 w-20 rounded-md bg-frog-sage/35" />
                <Skeleton className="h-5 w-28 rounded-md bg-frog-sage/30" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function PublicMenuPage() {
  return (
    <PublicShell>
      <Suspense fallback={<MenuSkeleton />}>
        <PublicMenuStream />
      </Suspense>
    </PublicShell>
  );
}
