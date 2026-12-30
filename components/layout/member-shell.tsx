"use client";

import { useTranslations } from "next-intl";
import {
  UnifiedMemberBottomNav,
  UnifiedMemberHeader,
} from "@/components/layout/public-member-nav";

export function MemberShell({
  children,
  isStaff = false,
  isAdminOrManager = false,
}: {
  children: React.ReactNode;
  isStaff?: boolean;
  isAdminOrManager?: boolean;
}) {
  const tBrand = useTranslations("brand");
  const tNav = useTranslations("nav");

  return (
    <div className="flex min-h-screen flex-col bg-frog-cream pb-24 text-frog-ink md:pb-0">
      <UnifiedMemberHeader
        isStaff={isStaff}
        isAdminOrManager={isAdminOrManager}
        logoHref="/club"
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-frog-ink/15 pb-2.5 font-mono text-[11px] uppercase tracking-widest text-frog-espresso">
          <span className="truncate">{tBrand("location")}</span>
          <span className="shrink-0">{tNav("memberDispatchStrip")}</span>
        </div>
        {children}
      </main>

      <UnifiedMemberBottomNav />
    </div>
  );
}
