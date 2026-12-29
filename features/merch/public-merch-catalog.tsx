"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  MapPin,
  Package,
  QrCode,
  ShoppingBag,
  Sparkles,
  Tag,
  Wallet,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { FrogLogo } from "@/components/brand/frog-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { PublicMemberSummary } from "@/lib/auth/session";
import { formatMad } from "@/lib/format";
import type { RewardConfig } from "@/lib/loyalty/schemas";
import type {
  PublicMerchItem,
  PublicMerchSnapshot,
  PublicMerchVariant,
} from "@/lib/merch/server";
import { cn } from "@/lib/utils";

function getLocalizedText(
  fr: string | null,
  en: string | null,
  locale: "fr" | "en",
): string | null {
  return locale === "en" ? (en ?? fr) : (fr ?? en);
}

export interface PublicMerchCatalogProps {
  snapshot: PublicMerchSnapshot;
  locale: "fr" | "en";
  member: PublicMemberSummary | null;
}

export function PublicMerchCatalog({
  snapshot,
  locale,
  member,
}: PublicMerchCatalogProps) {
  const t = useTranslations("merch");
  const { items, merchReward } = snapshot;

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      {/* Editorial Header (v2.1 neo-brutalist reference, D010) */}
      <section className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-frog-ink bg-frog-forest px-5 py-2.5 text-frog-cream sm:px-6">
          <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em]">
            <span
              className="h-2 w-2 rounded-full bg-frog-lime"
              aria-hidden="true"
            />
            <span>{t("header.locationStrip")}</span>
          </span>
          <Badge variant="lime" className="font-mono text-[10px] uppercase">
            <MapPin className="h-3 w-3" aria-hidden="true" />
            {t("header.inStoreOnlyBadge")}
          </Badge>
        </div>

        <div className="flex flex-col gap-6 p-5 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex items-start gap-4">
            <FrogLogo
              variant="icon"
              size="md"
              className="mt-0.5 border-2 border-frog-ink bg-frog-cream shadow-frog-sm"
            />
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="lime">{t("header.slogan")}</Badge>
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-frog-espresso">
                  {t("header.eyebrow")}
                </span>
              </div>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-frog-ink sm:text-4xl">
                {t("header.title")}
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-frog-ink/80 sm:text-base">
                {t("header.subtitle")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {member ? (
              <Button asChild variant="lime" size="default">
                <Link href="/club/wallet">
                  <Wallet className="h-4 w-4" aria-hidden="true" />
                  {t("header.walletCta")}
                </Link>
              </Button>
            ) : (
              <Button asChild variant="lime" size="default">
                <Link href="/register">
                  {t("header.joinClubCta")}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Member Merch Perk Banner */}
      <MerchPerkBanner
        merchReward={merchReward}
        locale={locale}
        member={member}
      />

      {/* Published Merch Grid or Clean Empty State (D006) */}
      {items.length === 0 ? (
        <section
          aria-labelledby="merch-empty-heading"
          className="rounded-2xl border-2 border-frog-ink bg-frog-paper p-6 shadow-frog sm:p-10"
        >
          <div className="mx-auto flex max-w-2xl flex-col items-start gap-5">
            <Badge variant="lime" className="font-mono text-xs uppercase">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {t("empty.badge")}
            </Badge>

            <div className="space-y-3">
              <h2
                id="merch-empty-heading"
                className="font-display text-2xl font-extrabold text-frog-ink sm:text-3xl"
              >
                {t("empty.title")}
              </h2>
              <p className="text-sm leading-relaxed text-frog-ink/80 sm:text-base">
                {t("empty.body")}
              </p>
              <p className="rounded-lg border-2 border-dashed border-frog-ink/30 bg-frog-cream px-3.5 py-2.5 font-mono text-xs text-frog-espresso">
                {t("empty.noteD006")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {member ? (
                <Button asChild variant="lime" size="lg">
                  <Link href="/club/wallet">
                    <Wallet className="h-4 w-4" aria-hidden="true" />
                    {t("empty.ctaWallet")}
                  </Link>
                </Button>
              ) : (
                <Button asChild variant="lime" size="lg">
                  <Link href="/register">
                    {t("empty.ctaRegister")}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              )}
              <Button asChild variant="outline" size="lg">
                <Link href="/menu">{t("empty.ctaMenu")}</Link>
              </Button>
            </div>
          </div>
        </section>
      ) : (
        <section aria-labelledby="merch-catalog-heading" className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-frog-ink pb-3">
            <div className="space-y-1">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-frog-espresso">
                {t("catalog.eyebrow")}
              </p>
              <h2
                id="merch-catalog-heading"
                className="font-display text-2xl font-extrabold tracking-tight text-frog-ink sm:text-3xl"
              >
                {t("catalog.title")}
              </h2>
            </div>
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-frog-espresso">
              {t("catalog.pieceCount", { count: items.length })}
            </span>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <MerchProductCard
                key={item.id}
                item={item}
                merchReward={merchReward}
                locale={locale}
              />
            ))}
          </div>

          {/* Counter-only Purchase Notice (D007) */}
          <aside
            aria-label={t("counterNotice.badge")}
            className="rounded-2xl border-2 border-frog-ink bg-frog-forest p-6 text-frog-cream shadow-frog sm:p-8"
          >
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-2xl space-y-2">
                <Badge variant="lime">
                  <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("counterNotice.badge")}
                </Badge>
                <h3 className="font-display text-xl font-bold tracking-tight text-frog-cream sm:text-2xl">
                  {t("counterNotice.title")}
                </h3>
                <p className="text-sm leading-relaxed text-frog-cream/85">
                  {t("counterNotice.body")}
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                {member ? (
                  <Button asChild variant="lime" size="lg">
                    <Link href="/club/card">
                      <QrCode className="h-4 w-4" aria-hidden="true" />
                      {t("counterNotice.cardCta")}
                    </Link>
                  </Button>
                ) : (
                  <Button asChild variant="lime" size="lg">
                    <Link href="/register">
                      {t("counterNotice.joinCta")}
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          </aside>
        </section>
      )}
    </div>
  );
}

function MerchPerkBanner({
  merchReward,
  locale,
  member,
}: {
  merchReward: RewardConfig | null;
  locale: "fr" | "en";
  member: PublicMemberSummary | null;
}) {
  const t = useTranslations("merch");

  return (
    <section
      aria-labelledby="merch-perk-heading"
      className="overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-cream shadow-frog-sm"
    >
      <div className="flex flex-col gap-4 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">
              <Tag className="h-3 w-3 text-frog-lime" aria-hidden="true" />
              {t("perkBanner.eyebrow")}
            </Badge>
            {merchReward?.isDraft ? (
              <Badge variant="outline">{t("perkBanner.draftBadge")}</Badge>
            ) : null}
          </div>

          {merchReward ? (
            <>
              <h2
                id="merch-perk-heading"
                className="font-display text-lg font-extrabold text-frog-ink sm:text-xl"
              >
                {t("perkBanner.rewardSummary", {
                  points: merchReward.pointsCost,
                  discount: formatMad(merchReward.discountCentimes, { locale }),
                  minSpend: formatMad(merchReward.minEligibleSpendCentimes, {
                    locale,
                  }),
                })}
              </h2>
              <p className="text-xs leading-relaxed text-frog-espresso sm:text-sm">
                {t("perkBanner.isolationNote")}
              </p>
            </>
          ) : (
            <>
              <h2
                id="merch-perk-heading"
                className="font-display text-lg font-extrabold text-frog-ink sm:text-xl"
              >
                {t("perkBanner.generalTitle")}
              </h2>
              <p className="text-xs leading-relaxed text-frog-espresso sm:text-sm">
                {t("perkBanner.generalBody")}
              </p>
            </>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          {member ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-lg border-2 border-frog-ink bg-frog-paper px-3 py-1.5 font-mono text-xs font-bold text-frog-forest">
                {t("perkBanner.memberBalance", {
                  points: member.pointsAvailable,
                })}
              </span>
              <Button asChild variant="outline" size="sm">
                <Link href="/club/wallet">{t("perkBanner.openWallet")}</Link>
              </Button>
            </div>
          ) : (
            <Button asChild variant="outline" size="sm">
              <Link href="/register">
                {t("perkBanner.joinFree")}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}

function MerchProductCard({
  item,
  merchReward,
  locale,
}: {
  item: PublicMerchItem;
  merchReward: RewardConfig | null;
  locale: "fr" | "en";
}) {
  const t = useTranslations("merch");
  const initialVariantId =
    item.variants.find((variant) => variant.inStock)?.id ??
    item.variants[0]?.id ??
    null;
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(
    initialVariantId,
  );

  const activeVariant: PublicMerchVariant | null =
    item.variants.find((variant) => variant.id === selectedVariantId) ??
    item.variants[0] ??
    null;

  const name = getLocalizedText(item.nameFr, item.nameEn, locale);
  const description = getLocalizedText(
    item.descriptionFr,
    item.descriptionEn,
    locale,
  );

  const activePriceCentimes = activeVariant
    ? activeVariant.effectivePriceCentimes
    : item.priceCentimes;

  const isSelectedInStock = activeVariant
    ? item.isAvailable && activeVariant.inStock
    : item.inStock;

  const isDiscountEligible =
    item.variants.length > 0 && merchReward !== null
      ? item.isRewardEligible &&
        activePriceCentimes >= merchReward.minEligibleSpendCentimes
      : item.merchDiscountEligible;

  return (
    <article
      className={cn(
        "flex h-full flex-col justify-between overflow-hidden rounded-2xl border-2 border-frog-ink bg-frog-paper shadow-frog transition-transform hover:-translate-y-0.5",
        !item.inStock && "opacity-85",
      )}
    >
      <div>
        {/* Card Header Strip */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-frog-ink bg-frog-forest px-4 py-2.5 text-frog-cream">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider">
            <Package className="h-3.5 w-3.5 text-frog-lime" aria-hidden="true" />
            {item.isHouseSignature
              ? t("card.signatureBadge")
              : t("card.editionBadge")}
          </span>
          <span className="rounded border border-frog-lime/40 bg-frog-ink/40 px-2.5 py-0.5 font-mono text-sm font-bold text-frog-lime">
            {formatMad(activePriceCentimes, { locale })}
          </span>
        </div>

        {/* Card Body */}
        <div className="space-y-4 p-5">
          <div className="space-y-2">
            <h3 className="font-display text-xl font-extrabold leading-snug text-frog-ink">
              {name}
            </h3>
            {description ? (
              <p className="text-sm leading-relaxed text-frog-espresso">
                {description}
              </p>
            ) : null}
          </div>

          {/* Stock & Member Discount Eligibility Badges */}
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isSelectedInStock ? "sage" : "espresso"}>
              {isSelectedInStock ? t("card.inStock") : t("card.outOfStock")}
            </Badge>

            {isSelectedInStock &&
            activeVariant?.trackInventory &&
            activeVariant.stockQuantity > 0 ? (
              <span className="rounded-md border border-frog-ink/25 bg-frog-cream px-2 py-0.5 font-mono text-[11px] font-semibold text-frog-espresso">
                {t("card.stockRemaining", {
                  count: activeVariant.stockQuantity,
                })}
              </span>
            ) : null}

            {isDiscountEligible ? (
              <Badge variant="lime">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                {merchReward
                  ? t("card.memberDiscountEligibleWithAmount", {
                      discount: formatMad(merchReward.discountCentimes, {
                        locale,
                      }),
                    })
                  : t("card.memberDiscountEligible")}
              </Badge>
            ) : null}
          </div>

          {/* Interactive Variant / Size Selector */}
          {item.variants.length > 0 ? (
            <div className="space-y-2 border-t border-frog-ink/15 pt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-espresso">
                  {t("card.variantsLabel")}
                </span>
                {activeVariant ? (
                  <span className="font-mono text-[11px] text-frog-espresso/80">
                    {t("card.skuLabel", { sku: activeVariant.sku })}
                  </span>
                ) : null}
              </div>

              <div
                role="group"
                aria-label={t("card.variantsGroupLabel", {
                  name: name ?? item.slug,
                })}
                className="flex flex-wrap gap-2"
              >
                {item.variants.map((variant) => {
                  const isSelected = activeVariant?.id === variant.id;
                  const variantLabel =
                    getLocalizedText(
                      variant.labelFr,
                      variant.labelEn,
                      locale,
                    ) ?? variant.sku;
                  const variantAvailable = item.isAvailable && variant.inStock;

                  return (
                    <button
                      key={variant.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedVariantId(variant.id)}
                      className={cn(
                        "inline-flex min-h-10 items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 font-mono text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frog-forest focus-visible:ring-offset-2",
                        isSelected
                          ? "border-frog-ink bg-frog-forest text-frog-cream shadow-frog-sm"
                          : variantAvailable
                            ? "border-frog-ink/40 bg-frog-cream text-frog-ink hover:border-frog-ink hover:bg-frog-sage/35"
                            : "border-dashed border-frog-ink/30 bg-frog-cream/60 text-frog-espresso/75 hover:border-frog-ink/60",
                      )}
                    >
                      <span>{variantLabel}</span>
                      {!variantAvailable ? (
                        <span
                          className={cn(
                            "rounded px-1 py-0.5 text-[10px] uppercase",
                            isSelected
                              ? "bg-frog-cream/20 text-frog-cream"
                              : "bg-frog-espresso/15 text-frog-espresso",
                          )}
                        >
                          {t("card.outOfStockShort")}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Counter-only Footer (Zero online cart / checkout per D007) */}
      <div className="border-t-2 border-dashed border-frog-ink/25 bg-frog-cream/70 px-5 py-3.5">
        <p className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-forest">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t("card.availableAtCounter")}</span>
        </p>
      </div>
    </article>
  );
}
