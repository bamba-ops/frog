import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

export function StorySection() {
  const t = useTranslations("landing.story");

  return (
    <section id="story" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
      <div className="mb-8 space-y-2">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-frog-espresso">
          {t("eyebrow")}
        </p>
        <h2 className="max-w-2xl font-display text-3xl font-bold tracking-tight text-frog-ink sm:text-4xl">
          {t("title")}
        </h2>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
        {/* Main Founder Story Card */}
        <article className="flex flex-col justify-between rounded-2xl border-2 border-frog-ink bg-frog-paper p-6 shadow-frog sm:p-8">
          <div className="space-y-4 text-base leading-relaxed text-frog-ink/90 sm:text-lg">
            <p className="font-medium text-frog-ink">{t("p1")}</p>
            <p className="text-frog-espresso">{t("p2")}</p>
            <blockquote className="rounded-lg border-l-4 border-frog-forest bg-frog-cream/80 px-4 py-3 font-serif text-base italic text-frog-forest sm:text-lg">
              {t("quote")}
            </blockquote>
          </div>

          <div className="mt-6 flex flex-wrap gap-2 pt-2">
            <Badge variant="default">{t("pill1")}</Badge>
            <Badge variant="sage">{t("pill2")}</Badge>
            <Badge variant="lime">{t("pill3")}</Badge>
          </div>
        </article>

        {/* Right Manifesto & Craft Stack */}
        <div className="grid gap-6">
          <div className="flex flex-col justify-between rounded-2xl border-2 border-frog-ink bg-frog-forest p-6 text-frog-cream shadow-frog">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-frog-lime">
              {t("manifestoLabel")}
            </span>
            <p className="mt-4 font-display text-2xl font-bold leading-snug sm:text-3xl">
              {t("manifestoQuote")}
            </p>
          </div>

          <div className="rounded-2xl border-2 border-frog-ink bg-frog-paper p-6 shadow-frog-sm">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-frog-espresso">
              {t("craftLabel")}
            </span>
            <h3 className="mt-2 font-display text-xl font-bold text-frog-ink">
              {t("craftTitle")}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-frog-espresso">
              {t("craftBody")}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
