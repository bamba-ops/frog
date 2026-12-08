import Link from "next/link";
import { ArrowRight, Disc3 } from "lucide-react";
import { useTranslations } from "next-intl";
import { FrogLogo } from "@/components/brand/frog-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function HeroSection() {
  const t = useTranslations("landing.hero");

  return (
    <section className="mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 sm:pt-12 lg:px-8 lg:pb-16 lg:pt-14">
      <div className="grid items-center gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
        {/* Left Editorial Column */}
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-md border-2 border-frog-ink bg-frog-paper px-2.5 py-1 shadow-frog-sm">
              <FrogLogo variant="icon" size="sm" className="border-0 bg-transparent p-0" />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-ink">
                {t("chapter")}
              </span>
            </span>
            <Badge variant="default">{t("locationBadge")}</Badge>
          </div>

          <h1 className="font-display text-4xl font-bold leading-[1.02] tracking-tight text-frog-ink sm:text-5xl lg:text-6xl">
            {t("titleStart")}{" "}
            <span className="inline-block font-serif italic text-frog-forest underline decoration-frog-lime decoration-4 underline-offset-8">
              {t("titleAccent")}
            </span>
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-frog-espresso sm:text-lg">
            {t("subtitle")}
          </p>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
            <Button asChild variant="lime" size="lg" className="w-full sm:w-auto">
              <Link href="/register">
                {t("ctaPrimary")}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="w-full sm:w-auto">
              <Link href="#story">{t("ctaSecondary")}</Link>
            </Button>
          </div>

          {/* 3 Editorial Identity Tiles (zero fabricated metrics) */}
          <div className="grid grid-cols-3 gap-2.5 pt-3 sm:gap-3">
            <div className="rounded-lg border-2 border-frog-ink bg-frog-paper p-3 shadow-frog-sm">
              <p className="font-display text-lg font-bold text-frog-forest sm:text-xl">
                {t("stat1Title")}
              </p>
              <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-frog-espresso">
                {t("stat1Sub")}
              </p>
            </div>
            <div className="rounded-lg border-2 border-frog-ink bg-frog-paper p-3 shadow-frog-sm">
              <p className="font-display text-lg font-bold text-frog-forest sm:text-xl">
                {t("stat2Title")}
              </p>
              <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-frog-espresso">
                {t("stat2Sub")}
              </p>
            </div>
            <div className="rounded-lg border-2 border-frog-ink bg-frog-paper p-3 shadow-frog-sm">
              <p className="font-display text-lg font-bold text-frog-forest sm:text-xl">
                {t("stat3Title")}
              </p>
              <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-frog-espresso">
                {t("stat3Sub")}
              </p>
            </div>
          </div>
        </div>

        {/* Right Editorial Visual Frame (labeled Concept Visual until real café photos arrive) */}
        <div className="relative">
          <div className="relative overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-forest p-6 text-frog-cream shadow-frog-lg sm:p-8">
            {/* Subtle vinyl groove rings */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full border border-frog-sage/20"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-8 h-48 w-48 rounded-full border border-frog-sage/20"
            />

            <div className="relative flex items-center justify-between gap-2">
              <Badge variant="lime">{t("conceptBadge")}</Badge>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-frog-sage">
                <Disc3 className="h-3.5 w-3.5 text-frog-lime" />
                33⅓ RPM
              </span>
            </div>

            <div className="relative my-8 flex flex-col items-center justify-center rounded-xl border-2 border-frog-ink bg-frog-cream px-6 py-10 text-center shadow-frog">
              <FrogLogo variant="stacked" size="lg" priority />
              <p className="mt-4 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-frog-espresso">
                Low Energy. High Standards.
              </p>
            </div>

            <div className="relative rounded-xl border-2 border-frog-ink bg-frog-paper p-4 text-frog-ink shadow-frog-sm">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-forest">
                ● {t("conceptCaptionTitle")}
              </p>
              <p className="mt-1 text-sm text-frog-espresso">{t("conceptCaptionSub")}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
