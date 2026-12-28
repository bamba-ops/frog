"use client";

import { useTranslations } from "next-intl";
import { FrogLogo } from "@/components/brand/frog-logo";

export default function RootLoading() {
  const t = useTranslations("common");

  return (
    <div className="min-h-screen bg-frog-cream text-frog-ink">
      {/* Subtle top electric-lime progress indicator */}
      <div
        role="progressbar"
        aria-label={t("loadingClub")}
        className="fixed inset-x-0 top-0 z-50 h-1 overflow-hidden bg-frog-forest/20"
      >
        <div className="animate-frog-progress h-full w-2/5 bg-frog-lime" />
      </div>

      <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4">
        <div className="animate-pulse">
          <FrogLogo variant="icon" size="md" />
        </div>
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-frog-espresso">
          {t("loadingClub")}
        </p>
      </div>
    </div>
  );
}
