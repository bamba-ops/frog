import { Coffee, Disc3, Shirt, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";

const PILLAR_ICONS = [Sparkles, Coffee, Shirt, Disc3] as const;

export function PillarsSection() {
  const t = useTranslations("landing.pillars");
  const items = t.raw("items") as Array<{
    num: string;
    tag: string;
    title: string;
    body: string;
    meta: string;
  }>;

  return (
    <section id="club" className="border-t-2 border-frog-ink/15 bg-frog-paper/60 py-14 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="space-y-2">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-frog-espresso">
              {t("eyebrow")}
            </p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-frog-ink sm:text-4xl">
              {t("title")}
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-frog-espresso sm:text-base">
            {t("subtitle")}
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item, idx) => {
            const Icon = PILLAR_ICONS[idx % PILLAR_ICONS.length];
            return (
              <article
                key={item.num}
                className="flex flex-col justify-between rounded-xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog-sm transition-transform hover:-translate-y-0.5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border-2 border-frog-ink bg-frog-lime/80 text-frog-ink">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-espresso">
                      {item.num} / {item.tag}
                    </span>
                  </div>
                  <h3 className="mt-5 font-display text-xl font-bold text-frog-ink">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-frog-espresso">
                    {item.body}
                  </p>
                </div>

                <div className="mt-6 border-t border-frog-ink/15 pt-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-forest">
                  {item.meta}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
