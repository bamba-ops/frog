import { useTranslations } from "next-intl";

export function MarqueeStrip() {
  const t = useTranslations("landing.marquee");
  const items = [t("item1"), t("item2"), t("item3"), t("item4"), t("item5")];

  return (
    <div
      aria-label="FROG Highlights"
      className="border-y-2 border-frog-ink bg-frog-sage/40 py-3"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-6 gap-y-2 px-4 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-frog-ink sm:px-6 lg:px-8">
        {items.map((item) => (
          <span key={item} className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-frog-forest" aria-hidden="true" />
            <span>{item}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
