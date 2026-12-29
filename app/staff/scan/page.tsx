import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Skeleton } from "@/components/ui/skeleton";
import { StaffScannerDesk } from "@/features/staff/staff-scanner-desk";
import { getStaffDeskContext } from "@/lib/staff/server";

async function StaffScannerStream() {
  const [desk, locale] = await Promise.all([
    getStaffDeskContext(),
    getLocale(),
  ]);

  return (
    <StaffScannerDesk
      desk={desk}
      locale={locale === "en" ? "en" : "fr"}
    />
  );
}

function StaffScanSkeleton() {
  return (
    <div className="space-y-6">
      {/* Header & Manual POS Banner Skeleton */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-4 w-36 bg-frog-sage/40" />
            <Skeleton className="h-8 w-64 bg-frog-sage/50" />
          </div>
          <Skeleton className="h-10 w-44 rounded-md bg-frog-sage/40" />
        </div>
        <div className="rounded-xl border-2 border-frog-ink bg-frog-paper p-4 shadow-frog-sm">
          <Skeleton className="h-4 w-3/4 bg-frog-sage/40" />
        </div>
      </div>

      {/* Main Two-Column Counter Grid Skeleton */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div className="space-y-4 rounded-xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog">
            <div className="flex gap-2">
              <Skeleton className="h-11 flex-1 rounded-md bg-frog-sage/40" />
              <Skeleton className="h-11 flex-1 rounded-md bg-frog-sage/30" />
            </div>
            <Skeleton className="h-56 w-full rounded-xl bg-frog-sage/35" />
            <Skeleton className="h-11 w-full rounded-md bg-frog-forest/30" />
          </div>
        </div>

        <div className="space-y-6 lg:col-span-7">
          <div className="space-y-4 rounded-xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog">
            <Skeleton className="h-6 w-48 bg-frog-sage/45" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Skeleton className="h-11 w-full rounded-md bg-frog-sage/30" />
              <Skeleton className="h-11 w-full rounded-md bg-frog-sage/30" />
            </div>
            <Skeleton className="h-24 w-full rounded-xl bg-frog-lime/40" />
            <Skeleton className="h-11 w-full rounded-md bg-frog-forest/35" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default async function StaffScanPage() {
  const t = await getTranslations("common");

  return (
    <div className="space-y-4">
      <Link
        href="/club"
        className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-frog-ink hover:text-frog-forest"
      >
        <ArrowLeft className="h-4 w-4" />
        {t("backToClub")}
      </Link>

      <Suspense fallback={<StaffScanSkeleton />}>
        <StaffScannerStream />
      </Suspense>
    </div>
  );
}
