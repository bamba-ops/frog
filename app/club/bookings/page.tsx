import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Skeleton } from "@/components/ui/skeleton";
import { MemberBookingsList } from "@/features/events/member-bookings-list";
import { requireMember } from "@/lib/auth/session";
import { getMemberBookingsSnapshot } from "@/lib/events/server";

async function MemberBookingsStream() {
  const [bookings, member, rawLocale] = await Promise.all([
    getMemberBookingsSnapshot(),
    requireMember(),
    getLocale(),
  ]);

  return (
    <MemberBookingsList
      initialBookings={bookings}
      memberCode={member.membership.member_code}
      memberName={member.profile.full_name}
      locale={rawLocale === "en" ? "en" : "fr"}
    />
  );
}

function BookingsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-4 w-36 bg-frog-sage/40" />
        <Skeleton className="h-8 w-64 bg-frog-sage/50" />
      </div>
      <Skeleton className="h-20 w-full rounded-xl bg-frog-sage/30" />
      <div className="space-y-4">
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="space-y-3 rounded-2xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog-sm"
          >
            <Skeleton className="h-6 w-52 bg-frog-sage/45" />
            <Skeleton className="h-4 w-72 bg-frog-sage/30" />
            <Skeleton className="h-9 w-40 rounded-md bg-frog-sage/35" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default async function ClubBookingsPage() {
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

      <Suspense fallback={<BookingsSkeleton />}>
        <MemberBookingsStream />
      </Suspense>
    </div>
  );
}
