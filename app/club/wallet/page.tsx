import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Skeleton } from "@/components/ui/skeleton";
import { WalletDashboard } from "@/features/member/wallet-dashboard";
import { getMemberWalletSnapshot } from "@/lib/loyalty/server";

async function WalletDashboardStream() {
  const [snapshot, locale] = await Promise.all([
    getMemberWalletSnapshot(),
    getLocale(),
  ]);

  return (
    <WalletDashboard
      snapshot={snapshot}
      locale={locale === "en" ? "en" : "fr"}
    />
  );
}

function WalletSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-lg bg-frog-sage/40" />
          <div className="space-y-2">
            <Skeleton className="h-3 w-32 bg-frog-sage/35" />
            <Skeleton className="h-7 w-48 bg-frog-sage/45" />
          </div>
        </div>
        <Skeleton className="h-6 w-24 rounded-md bg-frog-sage/40" />
      </div>

      {/* Hero Balance Skeleton */}
      <div className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-lime/55 shadow-frog">
        <div className="space-y-4 p-6">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-28 bg-frog-forest/30" />
            <Skeleton className="h-4 w-24 bg-frog-forest/20" />
          </div>
          <Skeleton className="h-14 w-44 bg-frog-forest/25" />
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-6 w-32 bg-frog-paper/70" />
            <Skeleton className="h-6 w-36 bg-frog-paper/70" />
          </div>
          <Skeleton className="h-11 w-full rounded-md bg-frog-forest/35" />
        </div>
        <div className="border-t-2 border-frog-ink bg-frog-paper px-6 py-3">
          <Skeleton className="h-4 w-48 bg-frog-sage/35" />
        </div>
      </div>

      {/* Rewards Grid Skeleton */}
      <div className="space-y-4">
        <div className="flex gap-2">
          <Skeleton className="h-10 w-20 rounded-full bg-frog-sage/35" />
          <Skeleton className="h-10 w-28 rounded-full bg-frog-sage/30" />
          <Skeleton className="h-10 w-24 rounded-full bg-frog-sage/30" />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="space-y-4 rounded-xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog-sm"
            >
              <div className="flex justify-between">
                <Skeleton className="h-5 w-20 bg-frog-sage/40" />
                <Skeleton className="h-5 w-24 bg-frog-sage/35" />
              </div>
              <Skeleton className="h-6 w-44 bg-frog-sage/45" />
              <Skeleton className="h-4 w-full bg-frog-sage/30" />
              <Skeleton className="h-9 w-full rounded-md bg-frog-sage/35" />
            </div>
          ))}
        </div>
      </div>

      {/* Ledger Skeleton */}
      <div className="rounded-xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog-sm">
        <div className="space-y-4">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Skeleton className="h-9 w-9 rounded-lg bg-frog-sage/35" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-36 bg-frog-sage/40" />
                  <Skeleton className="h-3 w-48 bg-frog-sage/30" />
                </div>
              </div>
              <Skeleton className="h-5 w-16 bg-frog-sage/40" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default async function MemberWalletPage() {
  const t = await getTranslations("common");

  return (
    <div className="space-y-4">
      <Link
        href="/club"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-md text-sm font-semibold text-frog-ink hover:text-frog-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t("backToClub")}
      </Link>

      <Suspense fallback={<WalletSkeleton />}>
        <WalletDashboardStream />
      </Suspense>
    </div>
  );
}
