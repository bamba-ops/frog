import Link from "next/link";
import { ArrowRight, QrCode, Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function LoyaltyPreviewSection() {
  const t = useTranslations("landing.loyalty");
  const steps = t.raw("steps") as Array<{
    badge: string;
    title: string;
    body: string;
  }>;

  return (
    <section className="border-y-2 border-frog-ink bg-frog-sage/30 py-14 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <Badge variant="lime">{t("eyebrow")}</Badge>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-frog-ink sm:text-4xl">
            {t("title")}
          </h2>
          <p className="mt-2 text-sm text-frog-espresso sm:text-base">{t("subtitle")}</p>
        </div>

        <div className="grid items-center gap-8 lg:grid-cols-[1.15fr_0.85fr]">
          {/* Left: Clear MVP Loyalty Mechanics (no unapproved tiers) */}
          <div className="space-y-4">
            {steps.map((step) => (
              <div
                key={step.badge}
                className="rounded-xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-frog-ink">
                    {step.title}
                  </h3>
                  <Badge variant="sage">{step.badge}</Badge>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-frog-espresso">
                  {step.body}
                </p>
              </div>
            ))}

            <div className="pt-2">
              <Button asChild variant="default" size="lg" className="w-full sm:w-auto">
                <Link href="/register">
                  {t("cta")}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>

          {/* Right: Stitch v2.1 Dark Forest Digital Pass Preview */}
          <div className="rounded-2xl border-2 border-frog-ink bg-frog-forest p-6 text-frog-cream shadow-frog-lg sm:p-7">
            <div className="flex items-center justify-between gap-2 border-b border-frog-cream/20 pb-4">
              <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-frog-cream">
                <Wallet className="h-4 w-4 text-frog-lime" />
                {t("cardHeader")}
              </span>
              <Badge variant="lime">{t("cardStatus")}</Badge>
            </div>

            <div className="mt-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-frog-sage">
                {t("cardSubtitle")}
              </p>
              <div className="mt-3 rounded-xl border-2 border-frog-ink bg-frog-ink/50 p-4">
                <p className="font-mono text-[10px] uppercase tracking-widest text-frog-sage">
                  {t("cardBalanceLabel")}
                </p>
                <p className="mt-1 font-display text-3xl font-bold tracking-tight text-frog-lime">
                  {t("cardBalanceValue")}
                </p>
                <p className="mt-1.5 font-mono text-xs text-frog-cream/85">
                  {t("cardCarryNote")}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-4 rounded-xl border-2 border-frog-ink bg-frog-cream p-4 text-frog-ink">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-frog-espresso">
                  {t("cardScanLabel")}
                </p>
                <p className="mt-1 font-mono text-sm font-bold tracking-wider text-frog-forest">
                  FROG-XXXXXX
                </p>
              </div>
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-lg border-2 border-frog-ink bg-frog-paper">
                <QrCode className="h-7 w-7 text-frog-forest" />
              </span>
            </div>

            <p className="mt-4 text-center font-mono text-[10px] uppercase tracking-widest text-frog-sage">
              {t("cardFootnote")}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
