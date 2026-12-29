import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Skeleton } from "@/components/ui/skeleton";
import { StaffCheckInDesk } from "@/features/staff/staff-checkin-desk";
import { getStaffDeskContext } from "@/lib/staff/server";

async function StaffCheckInStream() {
  const [desk, locale] = await Promise.all([
    getStaffDeskContext(),
    getLocale(),
  ]);

  return (
    <StaffCheckInDesk
      desk={desk}
      locale={locale === "en" ? "en" : "fr"}
    />
  );
}

function StaffCheckInSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-4 w-36 bg-frog-sage/40" />
          <Skeleton className="h-8 w-64 bg-frog-sage/50" />
        </div>
        <Skeleton className="h-11 w-56 rounded-md bg-frog-sage/35" />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog lg:col-span-6">
          <div className="flex gap-2">
            <Skeleton className="h-10 flex-1 rounded-md bg-frog-sage/35" />
            <Skeleton className="h-10 flex-1 rounded-md bg-frog-sage/30" />
          </div>
          <Skeleton className="h-11 w-full rounded-md bg-frog-sage/30" />
          <Skeleton className="h-11 w-full rounded-md bg-frog-lime/40" />
        </div>
        <div className="space-y-4 rounded-xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog lg:col-span-6">
          <Skeleton className="h-6 w-40 bg-frog-sage/45" />
          <Skeleton className="h-28 w-full rounded-xl bg-frog-sage/30" />
        </div>
      </div>
    </div>
  );
}

export default async function StaffCheckInPage() {
  const t = await getTranslations("common");

  return (
    <div className="space-y-4">
      <Link
        href="/club"
        className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-frog-ink hover:text-frog-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest rounded-md"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t("backToClub")}
      </Link>

      <Suspense fallback={<StaffCheckInSkeleton />}>
        <StaffCheckInStream />
      </Suspense>
    </div>
  );
}
