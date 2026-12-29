import type { Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { hasEnvVars } from "@/lib/utils";

export type PublicMenuScope = "drink" | "food";

export interface PublicMenuCategory {
  id: number;
  slug: string;
  scope: PublicMenuScope;
  nameFr: string;
  nameEn: string;
  sortOrder: number;
}

export interface PublicMenuItem {
  id: number;
  categoryId: number;
  slug: string;
  scope: PublicMenuScope;
  nameFr: string;
  nameEn: string;
  descriptionFr: string | null;
  descriptionEn: string | null;
  priceCentimes: number;
  isAvailable: boolean;
  isHouseSignature: boolean;
  isRewardEligible: boolean;
  tags: string[];
  imagePath: string | null;
  sortOrder: number;
}

export interface PublicMenuModifier {
  id: number;
  groupCode: string;
  code: string;
  nameFr: string;
  nameEn: string;
  priceDeltaCentimes: number;
  sortOrder: number;
}

export interface PublicMenuSnapshot {
  categories: PublicMenuCategory[];
  items: PublicMenuItem[];
  modifiers: PublicMenuModifier[];
}

export type CatalogCategoryRow = Pick<
  Tables<"catalog_categories">,
  "id" | "slug" | "scope" | "name_fr" | "name_en" | "sort_order" | "is_active"
>;

export type CatalogItemRow = Pick<
  Tables<"catalog_items">,
  | "id"
  | "category_id"
  | "slug"
  | "scope"
  | "name_fr"
  | "name_en"
  | "description_fr"
  | "description_en"
  | "price_centimes"
  | "status"
  | "is_available"
  | "is_house_signature"
  | "is_reward_eligible"
  | "tags"
  | "image_path"
  | "sort_order"
>;

export type CatalogModifierRow = Pick<
  Tables<"catalog_modifiers">,
  | "id"
  | "group_code"
  | "code"
  | "name_fr"
  | "name_en"
  | "price_delta_centimes"
  | "is_active"
  | "is_draft"
  | "sort_order"
>;

function isPublicMenuScope(scope: string): scope is PublicMenuScope {
  return scope === "drink" || scope === "food";
}

function compareBySortOrderThenId(
  a: { sortOrder: number; id: number },
  b: { sortOrder: number; id: number },
): number {
  if (a.sortOrder !== b.sortOrder) {
    return a.sortOrder - b.sortOrder;
  }
  return a.id - b.id;
}

/**
 * Pure filter enforcing D006: only published, positively priced drink/food items
 * can ever appear on the public digital menu.
 */
export function filterPublicMenuItems(
  rows: ReadonlyArray<CatalogItemRow>,
): PublicMenuItem[] {
  const result: PublicMenuItem[] = [];

  for (const row of rows) {
    if (row.status !== "published") {
      continue;
    }
    if (!isPublicMenuScope(row.scope)) {
      continue;
    }
    if (
      typeof row.price_centimes !== "number" ||
      !Number.isSafeInteger(row.price_centimes) ||
      row.price_centimes <= 0
    ) {
      continue;
    }

    result.push({
      id: row.id,
      categoryId: row.category_id,
      slug: row.slug,
      scope: row.scope,
      nameFr: row.name_fr,
      nameEn: row.name_en,
      descriptionFr: row.description_fr,
      descriptionEn: row.description_en,
      priceCentimes: row.price_centimes,
      isAvailable: row.is_available,
      isHouseSignature: row.is_house_signature,
      isRewardEligible: row.is_reward_eligible,
      tags: Array.isArray(row.tags) ? [...row.tags] : [],
      imagePath: row.image_path,
      sortOrder: row.sort_order,
    });
  }

  return result.sort(compareBySortOrderThenId);
}

/**
 * Keeps only active drink/food categories that contain at least one published item.
 */
export function filterPublicMenuCategories(
  rows: ReadonlyArray<CatalogCategoryRow>,
  items: ReadonlyArray<PublicMenuItem>,
): PublicMenuCategory[] {
  const categoryIdsWithItems = new Set<number>(
    items.map((item) => item.categoryId),
  );
  const result: PublicMenuCategory[] = [];

  for (const row of rows) {
    if (!row.is_active) {
      continue;
    }
    if (!isPublicMenuScope(row.scope)) {
      continue;
    }
    if (!categoryIdsWithItems.has(row.id)) {
      continue;
    }

    result.push({
      id: row.id,
      slug: row.slug,
      scope: row.scope,
      nameFr: row.name_fr,
      nameEn: row.name_en,
      sortOrder: row.sort_order,
    });
  }

  return result.sort(compareBySortOrderThenId);
}

/**
 * Keeps only approved (non-draft) active catalog modifiers.
 */
export function filterPublicMenuModifiers(
  rows: ReadonlyArray<CatalogModifierRow>,
): PublicMenuModifier[] {
  const result: PublicMenuModifier[] = [];

  for (const row of rows) {
    if (!row.is_active || row.is_draft) {
      continue;
    }
    if (
      typeof row.price_delta_centimes !== "number" ||
      !Number.isSafeInteger(row.price_delta_centimes) ||
      row.price_delta_centimes < 0
    ) {
      continue;
    }

    result.push({
      id: row.id,
      groupCode: row.group_code,
      code: row.code,
      nameFr: row.name_fr,
      nameEn: row.name_en,
      priceDeltaCentimes: row.price_delta_centimes,
      sortOrder: row.sort_order,
    });
  }

  return result.sort(compareBySortOrderThenId);
}

export type PublicMenuSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export interface PublicMenuServerDeps {
  createClient?: () => Promise<PublicMenuSupabaseClient>;
}

export async function getPublicMenuSnapshot(
  deps?: PublicMenuServerDeps,
): Promise<PublicMenuSnapshot> {
  if (!hasEnvVars && !deps?.createClient) {
    return { categories: [], items: [], modifiers: [] };
  }

  try {
    const getClient = deps?.createClient ?? createClient;
    const supabase = await getClient();

    const [categoriesRes, itemsRes, modifiersRes] = await Promise.all([
      supabase
        .from("catalog_categories")
        .select("id, slug, scope, name_fr, name_en, sort_order, is_active")
        .eq("is_active", true)
        .in("scope", ["drink", "food"])
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true }),
      supabase
        .from("catalog_items")
        .select(
          "id, category_id, slug, scope, name_fr, name_en, description_fr, description_en, price_centimes, status, is_available, is_house_signature, is_reward_eligible, tags, image_path, sort_order",
        )
        .eq("status", "published")
        .not("price_centimes", "is", null)
        .in("scope", ["drink", "food"])
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true }),
      supabase
        .from("catalog_modifiers")
        .select(
          "id, group_code, code, name_fr, name_en, price_delta_centimes, is_active, is_draft, sort_order",
        )
        .eq("is_active", true)
        .eq("is_draft", false)
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true }),
    ]);

    if (categoriesRes.error || itemsRes.error) {
      return { categories: [], items: [], modifiers: [] };
    }

    const candidateItems = filterPublicMenuItems(itemsRes.data ?? []);
    const categories = filterPublicMenuCategories(
      categoriesRes.data ?? [],
      candidateItems,
    );
    const activeCategoryIds = new Set<number>(categories.map((cat) => cat.id));
    const items = candidateItems.filter((item) =>
      activeCategoryIds.has(item.categoryId),
    );
    const modifiers = modifiersRes.error
      ? []
      : filterPublicMenuModifiers(modifiersRes.data ?? []);

    return {
      categories,
      items,
      modifiers,
    };
  } catch {
    return { categories: [], items: [], modifiers: [] };
  }
}
