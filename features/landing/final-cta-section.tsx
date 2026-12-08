import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { FrogLogo } from "@/components/brand/frog-logo";
import { Button } from "@/components/ui/button";

export function FinalCtaSection() {
  const t = useTranslations("landing.finalCta");
  const perks = [t("perk1"), t("perk2"), t("perk3")];

  return (
    <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8 lg:pb-20">
      <div className="relative overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-forest px-6 py-12 text-center text-frog-cream shadow-frog-lg sm:px-10 sm:py-16">
        <div className="mx-auto flex max-w-2xl flex-col items-center space-y-6">
          <FrogLogo variant="stacked" surface="dark" size="md" />

          <h2 className="font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
            {t("title")}
          </h2>

          <p className="max-w-lg text-base text-frog-cream/85 sm:text-lg">
            {t("subtitle")}
          </p>

          <div className="flex w-full flex-col items-center justify-center gap-3 pt-1 sm:w-auto sm:flex-row">
            <Button asChild variant="lime" size="lg" className="w-full sm:w-auto">
              <Link href="/register">
                {t("ctaPrimary")}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="w-full border-frog-cream/40 bg-frog-ink/30 text-frog-cream hover:bg-frog-ink/60 sm:w-auto"
            >
              <Link href="/login">{t("ctaLogin")}</Link>
            </Button>
          </div>

          <ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-2 font-mono text-xs uppercase tracking-wider text-frog-sage">
            {perks.map((perk) => (
              <li key={perk} className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-frog-lime" />
                <span>{perk}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
