import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { issueMemberQrAction } from "@/app/actions/auth";
import { Skeleton } from "@/components/ui/skeleton";
import { MemberQrCard } from "@/features/member/member-qr-card";
import { requireMember } from "@/lib/auth/session";
import { DRAFT_LOYALTY_RULE_D004 } from "@/lib/loyalty/rules";
import { getMemberWalletSnapshot } from "@/lib/loyalty/server";

async function MemberQrCardStream() {
  const [{ profile, membership, loyaltyAccount }, qr, rawLocale, walletRes] =
    await Promise.all([
      requireMember(),
      issueMemberQrAction(),
      getLocale(),
      getMemberWalletSnapshot().catch(() => null),
    ]);

  const rule = walletRes?.rule ?? DRAFT_LOYALTY_RULE_D004;
  const locale = rawLocale === "en" ? "en" : "fr";

  return (
    <MemberQrCard
      locale={locale}
      fullName={profile.full_name}
      memberCode={membership.member_code}
      pointsAvailable={loyaltyAccount.points_available}
      rulePointsPerStep={rule.pointsPerStep}
      ruleSpendStepCentimes={rule.spendStepCentimes}
      ruleStatus={rule.status}
      initialDataUrl={qr.ok ? qr.dataUrl : null}
      initialExpiresAt={qr.ok ? qr.expiresAt : null}
    />
  );
}

function QrCardSkeleton() {
  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-28 bg-frog-sage/40" />
        <Skeleton className="h-5 w-40 bg-frog-sage/30" />
      </div>
      <div className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog">
        <div className="h-20 bg-frog-forest p-4" />
        <div className="flex items-end justify-between border-b-2 border-dashed border-frog-ink/20 p-5">
          <div className="space-y-2">
            <Skeleton className="h-3 w-20 bg-frog-sage/35" />
            <Skeleton className="h-6 w-36 bg-frog-sage/40" />
            <Skeleton className="h-5 w-28 bg-frog-sage/30" />
          </div>
          <Skeleton className="h-10 w-24 bg-frog-sage/40" />
        </div>
        <div className="flex flex-col items-center p-6">
          <Skeleton className="aspect-square w-full max-w-[240px] rounded-xl bg-frog-sage/35" />
          <Skeleton className="mt-4 h-8 w-52 rounded-full bg-frog-lime/50" />
          <Skeleton className="mt-3 h-4 w-44 bg-frog-sage/30" />
        </div>
      </div>
    </div>
  );
}

export default async function MemberCardPage() {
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

      <Suspense fallback={<QrCardSkeleton />}>
        <MemberQrCardStream />
      </Suspense>
    </div>
  );
}
