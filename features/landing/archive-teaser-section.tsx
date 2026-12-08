import Link from "next/link";
import { ArrowRight, Calendar, Coffee, Shirt } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMad, type SupportedLocale } from "@/lib/format";

export function ArchiveTeaserSection() {
  const t = useTranslations("landing.archive");
  const locale = useLocale() as SupportedLocale;

  const items = t.raw("items") as Array<{
    badge: string;
    title: string;
    desc: string;
    priceCentimes: number;
    href: string;
  }>;

  const teasers = t.raw("teasers") as Array<{
    badge: string;
    title: string;
    desc: string;
    cta: string;
    href: string;
  }>;

  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
      <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-frog-espresso">
            {t("eyebrow")}
          </p>
          <h2 className="font-display text-3xl font-bold tracking-tight text-frog-ink sm:text-4xl">
            {t("title")}
          </h2>
          <p className="font-serif text-base italic text-frog-forest">{t("subtitle")}</p>
        </div>

        <Button asChild variant="outline" size="default">
          <Link href="/menu" prefetch={false}>
            {t("menuLink")}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </div>

      {/* 3 Priced CEO-Confirmed Menu Highlights */}
      <div className="grid gap-5 md:grid-cols-3">
        {items.map((item) => (
          <article
            key={item.title}
            className="flex flex-col justify-between rounded-2xl border-2 border-frog-ink bg-frog-paper p-5 shadow-frog-sm"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <Badge variant="lime">{item.badge}</Badge>
                <span className="rounded-md border-2 border-frog-ink bg-frog-forest px-2.5 py-0.5 font-mono text-xs font-bold text-frog-cream">
                  {formatMad(item.priceCentimes, { locale })}
                </span>
              </div>

              <div className="mt-4 flex h-28 items-center justify-center rounded-xl border-2 border-frog-ink/20 bg-frog-cream/80">
                <div className="flex flex-col items-center gap-1.5 text-frog-forest">
                  <Coffee className="h-7 w-7" />
                  <span className="font-mono text-[10px] uppercase tracking-widest text-frog-espresso">
                    {t("conceptTag")}
                  </span>
                </div>
              </div>

              <h3 className="mt-4 font-display text-xl font-bold text-frog-ink">
                {item.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-frog-espresso">
                {item.desc}
              </p>
            </div>
          </article>
        ))}
      </div>

      {/* Workshops & Merch Teaser Row */}
      <div className="mt-6 grid gap-5 md:grid-cols-2">
        {teasers.map((teaser, index) => {
          const Icon = index === 0 ? Calendar : Shirt;
          return (
            <article
              key={teaser.title}
              className="flex flex-col justify-between rounded-2xl border-2 border-frog-ink bg-frog-paper p-6 shadow-frog-sm sm:flex-row sm:items-center sm:gap-6"
            >
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-md border-2 border-frog-ink bg-frog-sage/45 text-frog-ink">
                    <Icon className="h-4 w-4" />
                  </span>
                  <Badge variant="outline">{teaser.badge}</Badge>
                </div>
                <h3 className="font-display text-xl font-bold text-frog-ink">
                  {teaser.title}
                </h3>
                <p className="text-sm leading-relaxed text-frog-espresso">
                  {teaser.desc}
                </p>
              </div>
              <div className="mt-4 shrink-0 sm:mt-0">
                <Button asChild variant="outline" size="default" className="w-full sm:w-auto">
                  <Link href={teaser.href} prefetch={false}>
                    {teaser.cta}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
