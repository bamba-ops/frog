"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Coffee,
  QrCode,
  Search,
  Sparkles,
  Star,
  Utensils,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { FrogLogo } from "@/components/brand/frog-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  PublicMenuCategory,
  PublicMenuItem,
  PublicMenuModifier,
  PublicMenuSnapshot,
} from "@/lib/catalog/public";
import { formatMad } from "@/lib/format";
import { cn } from "@/lib/utils";

type MenuFilter = "__all__" | "__signatures__" | `cat:${string}`;
type KnownMenuTag = "hot" | "iced" | "house_favorite" | "signature";

const KNOWN_MENU_TAGS: ReadonlySet<string> = new Set<KnownMenuTag>([
  "hot",
  "iced",
  "house_favorite",
  "signature",
]);

function isKnownMenuTag(tag: string): tag is KnownMenuTag {
  return KNOWN_MENU_TAGS.has(tag);
}

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function getLocalizedText(
  fr: string | null,
  en: string | null,
  locale: "fr" | "en",
): string | null {
  return locale === "en" ? (en ?? fr) : (fr ?? en);
}

interface PublicMenuBrowserProps {
  snapshot: PublicMenuSnapshot;
  locale: "fr" | "en";
}

export function PublicMenuBrowser({
  snapshot,
  locale,
}: PublicMenuBrowserProps) {
  const t = useTranslations("menu");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<MenuFilter>("__all__");

  const normalizedQuery = useMemo(
    () => normalizeSearchText(searchQuery),
    [searchQuery],
  );

  const allSignatureItems = useMemo(
    () => snapshot.items.filter((item) => item.isHouseSignature),
    [snapshot.items],
  );

  const searchFilteredItems = useMemo(() => {
    if (!normalizedQuery) {
      return snapshot.items;
    }

    return snapshot.items.filter((item) => {
      const haystack = normalizeSearchText(
        [
          item.nameFr,
          item.nameEn,
          item.descriptionFr ?? "",
          item.descriptionEn ?? "",
        ].join(" "),
      );
      return haystack.includes(normalizedQuery);
    });
  }, [snapshot.items, normalizedQuery]);

  const visibleSignatures = useMemo(
    () => searchFilteredItems.filter((item) => item.isHouseSignature),
    [searchFilteredItems],
  );

  const categorizedSections = useMemo(() => {
    if (activeFilter === "__signatures__") {
      return [];
    }

    const categoriesToRender =
      activeFilter === "__all__"
        ? snapshot.categories
        : snapshot.categories.filter(
            (cat) => `cat:${cat.slug}` === activeFilter,
          );

    const itemsByCategory = new Map<number, PublicMenuItem[]>();
    for (const item of searchFilteredItems) {
      const existing = itemsByCategory.get(item.categoryId);
      if (existing) {
        existing.push(item);
      } else {
        itemsByCategory.set(item.categoryId, [item]);
      }
    }

    return categoriesToRender
      .map((category) => ({
        category,
        items: itemsByCategory.get(category.id) ?? [],
      }))
      .filter((section) => section.items.length > 0);
  }, [activeFilter, snapshot.categories, searchFilteredItems]);

  const milkModifiers = useMemo(
    () => snapshot.modifiers.filter((mod) => mod.groupCode === "milk"),
    [snapshot.modifiers],
  );

  const supplementModifiers = useMemo(
    () => snapshot.modifiers.filter((mod) => mod.groupCode === "supplement"),
    [snapshot.modifiers],
  );

  const otherModifiers = useMemo(
    () =>
      snapshot.modifiers.filter(
        (mod) => mod.groupCode !== "milk" && mod.groupCode !== "supplement",
      ),
    [snapshot.modifiers],
  );

  const showSignaturesSection =
    (activeFilter === "__all__" || activeFilter === "__signatures__") &&
    visibleSignatures.length > 0;

  const hasCatalog = snapshot.items.length > 0;
  const visibleItemCount =
    activeFilter === "__signatures__"
      ? visibleSignatures.length
      : categorizedSections.reduce(
          (sum, section) => sum + section.items.length,
          0,
        );
  const hasVisibleResults = showSignaturesSection || visibleItemCount > 0;

  function handleResetFilters() {
    setSearchQuery("");
    setActiveFilter("__all__");
  }

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      {/* Editorial Header + Search + Category Pills */}
      <section className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog">
        <div className="border-b-2 border-frog-ink bg-frog-forest px-5 py-3 text-frog-cream sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] uppercase tracking-[0.14em]">
            <span className="inline-flex items-center gap-2">
              <span
                className="h-2 w-2 rounded-full bg-frog-lime"
                aria-hidden="true"
              />
              <span>{t("header.locationStrip")}</span>
            </span>
            <span className="text-frog-sage">{t("header.counterOnlyTag")}</span>
          </div>
        </div>

        <div className="space-y-6 p-5 sm:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex items-start gap-4">
              <FrogLogo
                variant="icon"
                size="md"
                className="mt-0.5 border-2 border-frog-ink bg-frog-cream shadow-frog-sm"
              />
              <div className="space-y-1.5">
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-frog-espresso">
                  {t("header.eyebrow")}
                </p>
                <h1 className="font-display text-3xl font-bold tracking-tight text-frog-ink sm:text-4xl">
                  {t("header.title")}
                </h1>
                <p className="max-w-2xl text-sm text-frog-espresso sm:text-base">
                  {t("header.subtitle")}
                </p>
              </div>
            </div>

            {/* Accessible Search Field */}
            <div className="w-full lg:max-w-sm">
              <label htmlFor="menu-search" className="sr-only">
                {t("search.label")}
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-frog-espresso"
                  aria-hidden="true"
                />
                <Input
                  id="menu-search"
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder={t("search.placeholder")}
                  className="h-11 rounded-lg border-2 border-frog-ink bg-frog-cream pl-10 pr-10 text-sm text-frog-ink placeholder:text-frog-espresso/70 focus-visible:ring-2 focus-visible:ring-frog-forest"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label={t("search.clear")}
                    className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-frog-espresso transition-colors hover:bg-frog-sage/40 hover:text-frog-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          {/* Category Pills */}
          {hasCatalog ? (
            <div
              role="group"
              aria-label={t("filters.groupLabel")}
              className="flex flex-wrap gap-2"
            >
              <FilterPill
                active={activeFilter === "__all__"}
                onClick={() => setActiveFilter("__all__")}
              >
                {t("filters.all")}
              </FilterPill>

              {allSignatureItems.length > 0 ? (
                <FilterPill
                  active={activeFilter === "__signatures__"}
                  onClick={() => setActiveFilter("__signatures__")}
                  highlight
                >
                  <Star
                    className={cn(
                      "h-3.5 w-3.5",
                      activeFilter === "__signatures__"
                        ? "fill-frog-lime text-frog-lime"
                        : "fill-frog-forest text-frog-forest",
                    )}
                    aria-hidden="true"
                  />
                  <span>{t("filters.signatures")}</span>
                </FilterPill>
              ) : null}

              {snapshot.categories.map((category) => (
                <FilterPill
                  key={category.id}
                  active={activeFilter === `cat:${category.slug}`}
                  onClick={() => setActiveFilter(`cat:${category.slug}`)}
                >
                  {getLocalizedText(category.nameFr, category.nameEn, locale)}
                </FilterPill>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {/* Empty Catalog State */}
      {!hasCatalog ? (
        <section
          aria-live="polite"
          className="rounded-2xl border-2 border-frog-ink bg-frog-paper p-8 text-center shadow-frog sm:p-12"
        >
          <div className="mx-auto max-w-md space-y-3">
            <Badge variant="outline">{t("emptyCatalog.badge")}</Badge>
            <h2 className="font-display text-2xl font-bold text-frog-ink">
              {t("emptyCatalog.title")}
            </h2>
            <p className="text-sm text-frog-espresso">
              {t("emptyCatalog.body")}
            </p>
          </div>
        </section>
      ) : !hasVisibleResults ? (
        /* Empty Search / Filter State */
        <section
          aria-live="polite"
          className="rounded-2xl border-2 border-frog-ink bg-frog-paper p-8 text-center shadow-frog sm:p-12"
        >
          <div className="mx-auto max-w-md space-y-4">
            <h2 className="font-display text-2xl font-bold text-frog-ink">
              {t("emptySearch.title")}
            </h2>
            <p className="text-sm text-frog-espresso">
              {t("emptySearch.body")}
            </p>
            <Button
              type="button"
              variant="lime"
              onClick={handleResetFilters}
            >
              {t("emptySearch.reset")}
            </Button>
          </div>
        </section>
      ) : (
        <div className="space-y-12">
          {/* House Signatures Highlight */}
          {showSignaturesSection ? (
            <section aria-labelledby="signatures-heading" className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-frog-ink pb-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant="lime">
                      <Star
                        className="h-3 w-3 fill-frog-ink text-frog-ink"
                        aria-hidden="true"
                      />
                      {t("signatures.badge")}
                    </Badge>
                  </div>
                  <h2
                    id="signatures-heading"
                    className="font-display text-2xl font-bold tracking-tight text-frog-ink sm:text-3xl"
                  >
                    {t("signatures.title")}
                  </h2>
                </div>
                <p className="font-mono text-xs uppercase tracking-wider text-frog-espresso">
                  {t("signatures.subtitle")}
                </p>
              </div>

              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {visibleSignatures.map((item) => (
                  <MenuItemCard
                    key={`sig-${item.id}`}
                    item={item}
                    locale={locale}
                    featured
                  />
                ))}
              </div>
            </section>
          ) : null}

          {/* Categorized Menu Sections */}
          {categorizedSections.map(({ category, items }) => (
            <CategorySection
              key={category.id}
              category={category}
              items={items}
              locale={locale}
            />
          ))}
        </div>
      )}

      {/* Approved Milk Options & Supplements */}
      {snapshot.modifiers.length > 0 ? (
        <section
          aria-labelledby="modifiers-heading"
          className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog"
        >
          <div className="border-b-2 border-frog-ink bg-frog-cream px-5 py-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-frog-espresso">
                  {t("modifiers.eyebrow")}
                </p>
                <h2
                  id="modifiers-heading"
                  className="font-display text-xl font-bold text-frog-ink sm:text-2xl"
                >
                  {t("modifiers.title")}
                </h2>
              </div>
              <Badge variant="outline">{t("modifiers.counterBadge")}</Badge>
            </div>
          </div>

          <div className="grid gap-6 p-5 sm:p-6 md:grid-cols-2">
            {milkModifiers.length > 0 ? (
              <ModifierGroupCard
                title={t("modifiers.milkTitle")}
                modifiers={milkModifiers}
                locale={locale}
              />
            ) : null}

            {supplementModifiers.length > 0 ? (
              <ModifierGroupCard
                title={t("modifiers.supplementsTitle")}
                modifiers={supplementModifiers}
                locale={locale}
              />
            ) : null}

            {otherModifiers.length > 0 ? (
              <ModifierGroupCard
                title={t("modifiers.otherTitle")}
                modifiers={otherModifiers}
                locale={locale}
              />
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Counter Ordering & Frog Points Callout */}
      <section
        aria-labelledby="counter-banner-heading"
        className="rounded-2xl border-2 border-frog-ink bg-frog-forest p-6 text-frog-cream shadow-frog sm:p-8"
      >
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <Badge variant="lime">{t("counterBanner.badge")}</Badge>
            <h2
              id="counter-banner-heading"
              className="font-display text-2xl font-bold tracking-tight text-frog-cream sm:text-3xl"
            >
              {t("counterBanner.title")}
            </h2>
            <p className="text-sm text-frog-cream/85 sm:text-base">
              {t("counterBanner.body")}
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Button asChild variant="lime" size="lg">
              <Link href="/register">{t("counterBanner.joinCta")} →</Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="border-frog-cream bg-frog-forest text-frog-cream hover:bg-frog-cream hover:text-frog-ink"
            >
              <Link href="/club/card">
                <QrCode className="h-4 w-4" aria-hidden="true" />
                {t("counterBanner.cardCta")}
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}

function FilterPill({
  active,
  highlight = false,
  onClick,
  children,
}: {
  active: boolean;
  highlight?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-10 items-center gap-1.5 rounded-full border-2 px-4 py-1.5 font-mono text-xs font-semibold uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest focus-visible:ring-offset-2",
        active
          ? "border-frog-ink bg-frog-forest text-frog-cream shadow-frog-sm"
          : highlight
            ? "border-frog-ink bg-frog-lime/45 text-frog-ink hover:bg-frog-lime"
            : "border-frog-ink/35 bg-frog-cream text-frog-ink hover:border-frog-ink hover:bg-frog-sage/30",
      )}
    >
      {children}
    </button>
  );
}

function CategorySection({
  category,
  items,
  locale,
}: {
  category: PublicMenuCategory;
  items: PublicMenuItem[];
  locale: "fr" | "en";
}) {
  const t = useTranslations("menu");
  const categoryName = getLocalizedText(
    category.nameFr,
    category.nameEn,
    locale,
  );
  const ScopeIcon = category.scope === "drink" ? Coffee : Utensils;

  return (
    <section
      aria-labelledby={`category-${category.slug}`}
      className="space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-frog-ink pb-3">
        <div className="flex items-center gap-2.5">
          <span
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-lg border-2 border-frog-ink",
              category.scope === "drink"
                ? "bg-frog-forest text-frog-lime"
                : "bg-frog-espresso text-frog-cream",
            )}
            aria-hidden="true"
          >
            <ScopeIcon className="h-4 w-4" />
          </span>
          <h2
            id={`category-${category.slug}`}
            className="font-display text-2xl font-bold tracking-tight text-frog-ink"
          >
            {categoryName}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline">
            {category.scope === "drink" ? t("scopes.drink") : t("scopes.food")}
          </Badge>
          <span className="font-mono text-xs font-semibold text-frog-espresso">
            {t("categoryCount", { count: items.length })}
          </span>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <MenuItemCard key={item.id} item={item} locale={locale} />
        ))}
      </div>
    </section>
  );
}

function MenuItemCard({
  item,
  locale,
  featured = false,
}: {
  item: PublicMenuItem;
  locale: "fr" | "en";
  featured?: boolean;
}) {
  const t = useTranslations("menu");
  const name = getLocalizedText(item.nameFr, item.nameEn, locale);
  const description = getLocalizedText(
    item.descriptionFr,
    item.descriptionEn,
    locale,
  );
  const displayTags = item.tags.filter(isKnownMenuTag);

  return (
    <article
      className={cn(
        "flex h-full flex-col justify-between gap-4 rounded-xl border-2 border-frog-ink bg-frog-paper p-5 transition-transform hover:-translate-y-0.5",
        featured ? "shadow-frog" : "shadow-frog-sm",
        !item.isAvailable && "opacity-80",
      )}
    >
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            {featured ? (
              <Badge variant="lime" className="mb-1">
                {t("signatures.cardBadge")}
              </Badge>
            ) : null}
            <h3 className="font-display text-lg font-bold leading-snug text-frog-ink">
              {name}
            </h3>
          </div>

          <span className="shrink-0 rounded-md border-2 border-frog-ink bg-frog-cream px-2.5 py-1 font-mono text-sm font-bold text-frog-forest">
            {formatMad(item.priceCentimes, { locale })}
          </span>
        </div>

        {description ? (
          <p className="text-sm leading-relaxed text-frog-espresso">
            {description}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-frog-ink/15 pt-3">
        <Badge variant={item.isAvailable ? "sage" : "espresso"}>
          {item.isAvailable
            ? t("availability.available")
            : t("availability.soldOut")}
        </Badge>

        {item.isRewardEligible ? (
          <Badge variant="outline" className="border-frog-forest/45 text-frog-forest">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {t("pointsEligible")}
          </Badge>
        ) : null}

        {displayTags.map((tag) => (
          <Badge key={tag} variant="secondary">
            {t(`tags.${tag}`)}
          </Badge>
        ))}
      </div>
    </article>
  );
}

function ModifierGroupCard({
  title,
  modifiers,
  locale,
}: {
  title: string;
  modifiers: PublicMenuModifier[];
  locale: "fr" | "en";
}) {
  const t = useTranslations("menu");

  return (
    <div className="rounded-xl border-2 border-frog-ink bg-frog-cream p-4">
      <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-frog-forest">
        {title}
      </h3>
      <ul className="mt-3 divide-y divide-frog-ink/15">
        {modifiers.map((modifier) => (
          <li
            key={modifier.id}
            className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
          >
            <span className="text-sm font-medium text-frog-ink">
              {getLocalizedText(modifier.nameFr, modifier.nameEn, locale)}
            </span>
            <span
              className={cn(
                "shrink-0 rounded border px-2 py-0.5 font-mono text-xs font-semibold",
                modifier.priceDeltaCentimes > 0
                  ? "border-frog-ink bg-frog-lime text-frog-ink"
                  : "border-frog-ink/30 bg-frog-paper text-frog-espresso",
              )}
            >
              {modifier.priceDeltaCentimes > 0
                ? `+${formatMad(modifier.priceDeltaCentimes, { locale })}`
                : t("modifiers.included")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
