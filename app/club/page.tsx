import { Suspense } from "react";
import { getLocale } from "next-intl/server";
import { Skeleton } from "@/components/ui/skeleton";
import { ClubDispatchDashboard } from "@/features/member/club-dispatch-dashboard";
import { requireMember, type MemberContext } from "@/lib/auth/session";
import { getPublicMenuSnapshot } from "@/lib/catalog/public";
import { getMemberBookingsSnapshot } from "@/lib/events/server";
import { DRAFT_LOYALTY_RULE_D004 } from "@/lib/loyalty/rules";
import { getMemberWalletSnapshot } from "@/lib/loyalty/server";
import { getPublicMerchSnapshot } from "@/lib/merch/server";

async function ClubDispatchStream({
  member,
  locale,
}: {
  member: MemberContext;
  locale: "fr" | "en";
}) {
  const [walletRes, menuRes, merchRes, bookingsRes] = await Promise.allSettled([
    getMemberWalletSnapshot(),
    getPublicMenuSnapshot(),
    getPublicMerchSnapshot(),
    getMemberBookingsSnapshot(),
  ]);

  const recentSales =
    walletRes.status === "fulfilled" ? walletRes.value.recentSales : [];
  const menu =
    menuRes.status === "fulfilled"
      ? menuRes.value
      : { categories: [], items: [], modifiers: [] };
  const merch =
    merchRes.status === "fulfilled"
      ? merchRes.value
      : { items: [], merchReward: null, rule: DRAFT_LOYALTY_RULE_D004 };
  const bookings =
    bookingsRes.status === "fulfilled" ? bookingsRes.value : [];

  const firstName =
    member.profile.full_name.split(" ")[0] || member.profile.full_name;

  return (
    <ClubDispatchDashboard
      locale={locale}
      firstName={firstName}
      fullName={member.profile.full_name}
      memberCode={member.membership.member_code}
      membershipStatus={member.membership.status}
      pointsAvailable={member.loyaltyAccount.points_available}
      pointsHeld={member.loyaltyAccount.points_held}
      lifetimePointsEarned={member.loyaltyAccount.lifetime_points_earned}
      spendCarryCentimes={member.loyaltyAccount.spend_carry_centimes}
      staffRoles={member.staffRoles.map((r) => r.role)}
      recentSales={recentSales}
      bookings={bookings}
      menu={menu}
      merch={merch}
    />
  );
}

function ClubHomeSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-5 w-44 bg-frog-sage/40" />
          <Skeleton className="h-10 w-64 bg-frog-sage/50" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-28 rounded-md bg-frog-sage/35" />
          <Skeleton className="h-9 w-24 rounded-md bg-frog-sage/35" />
        </div>
      </div>

      <div className="rounded-2xl border-2 border-frog-ink bg-frog-lime/55 p-6 shadow-frog">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-4 w-36 bg-frog-forest/25" />
            <Skeleton className="h-8 w-48 bg-frog-forest/30" />
          </div>
          <Skeleton className="h-16 w-28 rounded-xl bg-frog-paper/75" />
        </div>
        <Skeleton className="mt-6 h-8 w-56 bg-frog-forest/20" />
      </div>

      <Skeleton className="h-14 w-full rounded-xl bg-frog-sage/35" />
      <Skeleton className="h-64 w-full rounded-2xl bg-frog-sage/30" />
    </div>
  );
}

export default async function ClubHomePage() {
  const [member, rawLocale] = await Promise.all([
    requireMember(),
    getLocale(),
  ]);

  const locale = rawLocale === "en" ? "en" : "fr";

  return (
    <Suspense fallback={<ClubHomeSkeleton />}>
      <ClubDispatchStream member={member} locale={locale} />
    </Suspense>
  );
}
