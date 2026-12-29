import { describe, expect, it } from "vitest";
import {
  filterPublicMenuCategories,
  filterPublicMenuItems,
  filterPublicMenuModifiers,
  type CatalogCategoryRow,
  type CatalogItemRow,
  type CatalogModifierRow,
} from "@/lib/catalog/public";

function makeItemRow(overrides: Partial<CatalogItemRow> = {}): CatalogItemRow {
  return {
    id: 1,
    category_id: 10,
    slug: "pistachio-frog",
    scope: "drink",
    name_fr: "Pistachio Frog",
    name_en: "Pistachio Frog",
    description_fr: "Double espresso, lait, crème de pistache.",
    description_en: "Double espresso, milk, pistachio cream.",
    price_centimes: 4500,
    status: "published",
    is_available: true,
    is_house_signature: true,
    is_reward_eligible: true,
    tags: ["signature"],
    image_path: null,
    sort_order: 10,
    ...overrides,
  };
}

function makeCategoryRow(
  overrides: Partial<CatalogCategoryRow> = {},
): CatalogCategoryRow {
  return {
    id: 10,
    slug: "signatures",
    scope: "drink",
    name_fr: "Signatures FROG",
    name_en: "FROG Signatures",
    sort_order: 30,
    is_active: true,
    ...overrides,
  };
}

function makeModifierRow(
  overrides: Partial<CatalogModifierRow> = {},
): CatalogModifierRow {
  return {
    id: 1,
    group_code: "milk",
    code: "milk_oat",
    name_fr: "Lait d'avoine",
    name_en: "Oat Milk",
    price_delta_centimes: 0,
    is_active: true,
    is_draft: false,
    sort_order: 30,
    ...overrides,
  };
}

describe("Public Digital Menu Catalog Filters (D006)", () => {
  describe("filterPublicMenuItems", () => {
    it("strictly excludes draft, archived, unpriced, zero/negative/float price, and merch items", () => {
      const rows: CatalogItemRow[] = [
        // Published priced items (must pass)
        makeItemRow({
          id: 101,
          slug: "pistachio-frog",
          name_fr: "Pistachio Frog",
          name_en: "Pistachio Frog",
          price_centimes: 4500,
          sort_order: 10,
        }),
        makeItemRow({
          id: 102,
          slug: "bamba",
          name_fr: "Bamba",
          name_en: "Bamba",
          price_centimes: 4200,
          sort_order: 30,
        }),
        makeItemRow({
          id: 103,
          category_id: 20,
          slug: "banana-bread",
          scope: "food",
          name_fr: "Banana Bread",
          name_en: "Banana Bread",
          price_centimes: 2400,
          is_house_signature: false,
          tags: ["house_favorite"],
          sort_order: 50,
        }),
        // D006 unpriced drafts (must be strictly excluded)
        makeItemRow({
          id: 201,
          slug: "pink-pond",
          name_fr: "Pink Pond",
          name_en: "Pink Pond",
          price_centimes: null,
          status: "draft",
          tags: ["price_tbc"],
        }),
        makeItemRow({
          id: 202,
          slug: "orange-splash",
          name_fr: "Orange Splash",
          name_en: "Orange Splash",
          price_centimes: null,
          status: "draft",
          tags: ["price_tbc"],
        }),
        makeItemRow({
          id: 203,
          category_id: 20,
          slug: "pistachio-blondie",
          scope: "food",
          name_fr: "Pistachio Blondie",
          name_en: "Pistachio Blondie",
          price_centimes: null,
          status: "draft",
          is_house_signature: false,
          tags: ["price_tbc"],
        }),
        // Draft with price (must be excluded)
        makeItemRow({
          id: 204,
          category_id: 20,
          slug: "granola-nuts-bowl-draft",
          scope: "food",
          name_fr: "Honey Mood (Nom à confirmer)",
          name_en: "Honey Mood (Name TBC)",
          price_centimes: 4000,
          status: "draft",
        }),
        // Archived item (must be excluded)
        makeItemRow({
          id: 205,
          slug: "archived-latte",
          price_centimes: 3200,
          status: "archived",
        }),
        // Published but null / zero / negative / float price (defense in depth)
        makeItemRow({
          id: 206,
          slug: "published-null-price",
          price_centimes: null,
          status: "published",
        }),
        makeItemRow({
          id: 207,
          slug: "published-zero-price",
          price_centimes: 0,
          status: "published",
        }),
        makeItemRow({
          id: 208,
          slug: "published-negative-price",
          price_centimes: -500,
          status: "published",
        }),
        makeItemRow({
          id: 209,
          slug: "published-float-price",
          price_centimes: 45.5,
          status: "published",
        }),
        // Merch item even if published and priced (must be excluded from /menu)
        makeItemRow({
          id: 210,
          category_id: 30,
          slug: "zero-hops-tee",
          scope: "merch",
          name_fr: "T-Shirt Zero Hops Given",
          name_en: "Zero Hops Given Tee",
          price_centimes: 25000,
          status: "published",
        }),
      ];

      const filtered = filterPublicMenuItems(rows);
      const slugs = filtered.map((item) => item.slug);

      expect(slugs).toEqual(["pistachio-frog", "bamba", "banana-bread"]);
      expect(slugs).not.toContain("pink-pond");
      expect(slugs).not.toContain("orange-splash");
      expect(slugs).not.toContain("pistachio-blondie");
      expect(slugs).not.toContain("zero-hops-tee");
    });

    it("sorts published items by sort_order ascending then id ascending", () => {
      const rows: CatalogItemRow[] = [
        makeItemRow({ id: 5, slug: "second-same-order", sort_order: 20 }),
        makeItemRow({ id: 2, slug: "first-same-order", sort_order: 20 }),
        makeItemRow({ id: 9, slug: "earliest-order", sort_order: 10 }),
      ];

      const filtered = filterPublicMenuItems(rows);
      expect(filtered.map((item) => item.slug)).toEqual([
        "earliest-order",
        "first-same-order",
        "second-same-order",
      ]);
    });
  });

  describe("filterPublicMenuCategories", () => {
    it("keeps only active drink/food categories with at least one published item", () => {
      const publishedItems = filterPublicMenuItems([
        makeItemRow({ id: 1, category_id: 10, slug: "pistachio-frog", scope: "drink" }),
        makeItemRow({ id: 2, category_id: 20, slug: "banana-bread", scope: "food" }),
      ]);

      const categories: CatalogCategoryRow[] = [
        makeCategoryRow({
          id: 20,
          slug: "bakery",
          scope: "food",
          name_fr: "Pâtisseries",
          name_en: "Bakery",
          sort_order: 90,
          is_active: true,
        }),
        makeCategoryRow({
          id: 10,
          slug: "signatures",
          scope: "drink",
          name_fr: "Signatures FROG",
          name_en: "FROG Signatures",
          sort_order: 30,
          is_active: true,
        }),
        // Empty category (no published items)
        makeCategoryRow({
          id: 11,
          slug: "matcha",
          scope: "drink",
          name_fr: "Matcha",
          name_en: "Matcha",
          sort_order: 40,
          is_active: true,
        }),
        // Inactive category even if items exist
        makeCategoryRow({
          id: 10,
          slug: "inactive-dup",
          scope: "drink",
          sort_order: 5,
          is_active: false,
        }),
        // Merch category
        makeCategoryRow({
          id: 30,
          slug: "merch-apparel",
          scope: "merch",
          name_fr: "Merch & Lifestyle",
          name_en: "Merch & Lifestyle",
          sort_order: 100,
          is_active: true,
        }),
      ];

      const filtered = filterPublicMenuCategories(categories, publishedItems);
      expect(filtered.map((cat) => cat.slug)).toEqual(["signatures", "bakery"]);
    });
  });

  describe("filterPublicMenuModifiers", () => {
    it("keeps only active non-draft modifiers with valid non-negative price deltas", () => {
      const modifiers: CatalogModifierRow[] = [
        makeModifierRow({
          id: 5,
          group_code: "supplement",
          code: "extra_sauce",
          name_fr: "Supplément sauce",
          name_en: "Extra Sauce",
          price_delta_centimes: 1000,
          sort_order: 50,
        }),
        makeModifierRow({
          id: 4,
          group_code: "supplement",
          code: "extra_syrup",
          name_fr: "Supplément sirop",
          name_en: "Extra Syrup",
          price_delta_centimes: 500,
          sort_order: 40,
        }),
        makeModifierRow({
          id: 1,
          group_code: "milk",
          code: "milk_regular",
          name_fr: "Lait entier",
          name_en: "Regular Milk",
          price_delta_centimes: 0,
          sort_order: 10,
        }),
        // Draft unapproved milk surcharge (D006 — must be excluded)
        makeModifierRow({
          id: 6,
          group_code: "milk",
          code: "milk_oat_surcharge_draft",
          name_fr: "Supplément lait d'avoine (brouillon)",
          name_en: "Oat Milk Surcharge (draft)",
          price_delta_centimes: 500,
          is_active: true,
          is_draft: true,
          sort_order: 35,
        }),
        // Inactive modifier (must be excluded)
        makeModifierRow({
          id: 7,
          group_code: "supplement",
          code: "seasonal_topping",
          price_delta_centimes: 500,
          is_active: false,
          is_draft: false,
          sort_order: 60,
        }),
        // Negative price delta (must be excluded)
        makeModifierRow({
          id: 8,
          group_code: "supplement",
          code: "negative_delta",
          price_delta_centimes: -100,
          is_active: true,
          is_draft: false,
          sort_order: 70,
        }),
      ];

      const filtered = filterPublicMenuModifiers(modifiers);
      expect(filtered.map((mod) => mod.code)).toEqual([
        "milk_regular",
        "extra_syrup",
        "extra_sauce",
      ]);
      expect(filtered[0]?.priceDeltaCentimes).toBe(0);
      expect(filtered[1]?.priceDeltaCentimes).toBe(500);
      expect(filtered[2]?.priceDeltaCentimes).toBe(1000);
    });
  });
});
