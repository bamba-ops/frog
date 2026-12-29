import {
  requireStaffRole,
  type MemberContext,
  type StaffRoleName,
} from "@/lib/auth/session";
import type { CatalogItemRow } from "@/lib/catalog/public";
import {
  DRAFT_LOYALTY_RULE_D004,
  evaluateRewardEligibility,
  mapLoyaltyRuleRow,
  mapRewardRow,
} from "@/lib/loyalty/rules";
import type { LoyaltyRuleConfig, RewardConfig } from "@/lib/loyalty/schemas";
import type { Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { hasEnvVars } from "@/lib/utils";
import {
  adjustVariantStockInputSchema,
  type AdjustVariantStockInput,
  type StockMovementType,
} from "./schemas";

export type MerchSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type MerchVariantRow = Pick<
  Tables<"catalog_variants">,
  | "id"
  | "item_id"
  | "sku"
  | "label_fr"
  | "label_en"
  | "price_override_centimes"
  | "track_inventory"
  | "stock_quantity"
  | "is_available"
  | "sort_order"
>;

export interface PublicMerchVariant {
  id: number;
  itemId: number;
  sku: string;
  labelFr: string;
  labelEn: string;
  priceOverrideCentimes: number | null;
  effectivePriceCentimes: number;
  trackInventory: boolean;
  stockQuantity: number;
  inStock: boolean;
  isAvailable: boolean;
  sortOrder: number;
}

export interface PublicMerchItem {
  id: number;
  categoryId: number;
  slug: string;
  scope: "merch";
  nameFr: string;
  nameEn: string;
  descriptionFr: string | null;
  descriptionEn: string | null;
  priceCentimes: number;
  isAvailable: boolean;
  isHouseSignature: boolean;
  isRewardEligible: boolean;
  merchDiscountEligible: boolean;
  inStock: boolean;
  tags: string[];
  imagePath: string | null;
  sortOrder: number;
  variants: PublicMerchVariant[];
}

export interface PublicMerchSnapshot {
  items: PublicMerchItem[];
  merchReward: RewardConfig | null;
  rule: LoyaltyRuleConfig;
}

export type MerchErrorCode =
  | "unauthorized"
  | "conflict"
  | "business_rule"
  | "not_found"
  | "validation"
  | "unknown";

export interface MappedMerchError {
  code: MerchErrorCode;
  message: string;
  sqlstate?: string;
}

export type MerchActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: MappedMerchError };

export interface AdjustVariantStockResult {
  movementId: number;
  variantId: number;
  sku: string | null;
  stockAfter: number;
  idempotentReplay: boolean;
}

export interface MerchServerDeps {
  createClient?: () => Promise<MerchSupabaseClient>;
  requireStaffRole?: (
    allowedRoles: readonly StaffRoleName[],
    storeId?: number,
  ) => Promise<MemberContext>;
}

/**
 * Local typed RPC interface for `adjust_variant_stock` until the local
 * migration is applied and regenerated into `database.types.ts`.
 */
interface MerchStockRpcClient {
  rpc(
    fn: "adjust_variant_stock",
    args: {
      p_variant_id: number;
      p_movement_type: StockMovementType;
      p_quantity_delta: number;
      p_reason: string;
      p_idempotency_key: string;
      p_sale_id?: number | null;
    },
  ): Promise<{ data: unknown; error: unknown }>;
}

const SQLSTATE_MAP: Record<
  string,
  { code: MerchErrorCode; message: string }
> = {
  "42501": {
    code: "unauthorized",
    message: "Manager or Admin role is required to adjust inventory.",
  },
  "23505": {
    code: "conflict",
    message:
      "This idempotency key was already used with different stock adjustment parameters.",
  },
  P0001: {
    code: "business_rule",
    message:
      "Insufficient stock or inventory tracking is disabled for this variant.",
  },
  P0002: {
    code: "not_found",
    message: "The requested catalog variant could not be found.",
  },
  "22023": {
    code: "validation",
    message: "The submitted stock adjustment parameters are invalid.",
  },
};

export function mapMerchError(error: unknown): MappedMerchError {
  if (error && typeof error === "object") {
    const record = error as { code?: unknown };
    const sqlstate =
      typeof record.code === "string" ? record.code.trim() : undefined;
    if (sqlstate && sqlstate in SQLSTATE_MAP) {
      const mapped = SQLSTATE_MAP[sqlstate];
      return {
        code: mapped.code,
        message: mapped.message,
        sqlstate,
      };
    }
    if (sqlstate) {
      return {
        code: "unknown",
        message: "An unexpected inventory error occurred.",
        sqlstate,
      };
    }
  }

  return {
    code: "unknown",
    message: "An unexpected inventory error occurred.",
  };
}

function validationError(message: string): MappedMerchError {
  return {
    code: "validation",
    message,
    sqlstate: "22023",
  };
}

function unauthorizedError(message: string): MappedMerchError {
  return {
    code: "unauthorized",
    message,
    sqlstate: "42501",
  };
}

export function hasManagerOrAdminRole(
  staffRoles: readonly Tables<"staff_roles">[],
): boolean {
  return staffRoles.some(
    (sr) => sr.is_active && (sr.role === "manager" || sr.role === "admin"),
  );
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
 * Pure filter enforcing D006 & D004:
 * - Keeps ONLY `status === "published"`, `scope === "merch"`, positive safe integer `price_centimes`.
 * - Attaches available variants sorted by `(sort_order, id)` with computed `effectivePriceCentimes` & `inStock`.
 * - Evaluates `merchDiscountEligible` via the shared loyalty engine `evaluateRewardEligibility`.
 */
export function filterPublicMerchItems(
  items: ReadonlyArray<CatalogItemRow>,
  variants: ReadonlyArray<MerchVariantRow>,
  merchReward: RewardConfig | null,
  rule: LoyaltyRuleConfig = DRAFT_LOYALTY_RULE_D004,
): PublicMerchItem[] {
  const variantsByItemId = new Map<number, MerchVariantRow[]>();

  for (const variant of variants) {
    if (!variant.is_available) {
      continue;
    }
    const list = variantsByItemId.get(variant.item_id) ?? [];
    list.push(variant);
    variantsByItemId.set(variant.item_id, list);
  }

  const result: PublicMerchItem[] = [];

  for (const row of items) {
    if (row.status !== "published") {
      continue;
    }
    if (row.scope !== "merch") {
      continue;
    }
    if (
      typeof row.price_centimes !== "number" ||
      !Number.isSafeInteger(row.price_centimes) ||
      row.price_centimes <= 0
    ) {
      continue;
    }

    const basePriceCentimes = row.price_centimes;
    const rawVariants = variantsByItemId.get(row.id) ?? [];
    const mappedVariants: PublicMerchVariant[] = rawVariants
      .map((variant) => {
        const hasValidOverride =
          typeof variant.price_override_centimes === "number" &&
          Number.isSafeInteger(variant.price_override_centimes) &&
          variant.price_override_centimes > 0;
        const effectivePriceCentimes = hasValidOverride
          ? (variant.price_override_centimes as number)
          : basePriceCentimes;
        const inStock =
          !variant.track_inventory || variant.stock_quantity > 0;

        return {
          id: variant.id,
          itemId: variant.item_id,
          sku: variant.sku,
          labelFr: variant.label_fr,
          labelEn: variant.label_en,
          priceOverrideCentimes: hasValidOverride
            ? (variant.price_override_centimes as number)
            : null,
          effectivePriceCentimes,
          trackInventory: variant.track_inventory,
          stockQuantity: variant.stock_quantity,
          inStock,
          isAvailable: variant.is_available,
          sortOrder: variant.sort_order,
        };
      })
      .sort(compareBySortOrderThenId);

    const merchDiscountEligible =
      row.is_reward_eligible && merchReward !== null
        ? evaluateRewardEligibility({
            reward: merchReward,
            pointsAvailable: merchReward.pointsCost,
            eligibleCafeCentimes: 0,
            eligibleMerchCentimes: basePriceCentimes,
            rule,
          }).eligible
        : false;

    const itemInStock =
      mappedVariants.length > 0
        ? row.is_available && mappedVariants.some((variant) => variant.inStock)
        : row.is_available;

    result.push({
      id: row.id,
      categoryId: row.category_id,
      slug: row.slug,
      scope: "merch",
      nameFr: row.name_fr,
      nameEn: row.name_en,
      descriptionFr: row.description_fr,
      descriptionEn: row.description_en,
      priceCentimes: basePriceCentimes,
      isAvailable: row.is_available,
      isHouseSignature: row.is_house_signature,
      isRewardEligible: row.is_reward_eligible,
      merchDiscountEligible,
      inStock: itemInStock,
      tags: Array.isArray(row.tags) ? [...row.tags] : [],
      imagePath: row.image_path,
      sortOrder: row.sort_order,
      variants: mappedVariants,
    });
  }

  return result.sort(compareBySortOrderThenId);
}

/**
 * Loads the public merchandise catalog snapshot (strictly published & priced `merch` items,
 * available variants, active merch reward tier, and active or latest draft loyalty rule).
 */
export async function getPublicMerchSnapshot(
  deps?: Pick<MerchServerDeps, "createClient">,
): Promise<PublicMerchSnapshot> {
  if (!hasEnvVars && !deps?.createClient) {
    return {
      items: [],
      merchReward: null,
      rule: DRAFT_LOYALTY_RULE_D004,
    };
  }

  try {
    const getClient = deps?.createClient ?? createClient;
    const supabase = await getClient();

    const [itemsRes, variantsRes, rewardsRes, rulesRes] = await Promise.all([
      supabase
        .from("catalog_items")
        .select(
          "id, category_id, slug, scope, name_fr, name_en, description_fr, description_en, price_centimes, status, is_available, is_house_signature, is_reward_eligible, tags, image_path, sort_order",
        )
        .eq("scope", "merch")
        .eq("status", "published")
        .not("price_centimes", "is", null)
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true }),
      supabase
        .from("catalog_variants")
        .select(
          "id, item_id, sku, label_fr, label_en, price_override_centimes, track_inventory, stock_quantity, is_available, sort_order",
        )
        .eq("is_available", true)
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true }),
      supabase
        .from("rewards")
        .select("*")
        .eq("is_active", true)
        .contains("eligible_scopes", ["merch"])
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true }),
      supabase
        .from("loyalty_rule_versions")
        .select("*")
        .in("status", ["active", "draft"])
        .order("version_number", { ascending: false }),
    ]);

    if (itemsRes.error) {
      return {
        items: [],
        merchReward: null,
        rule: DRAFT_LOYALTY_RULE_D004,
      };
    }

    const ruleRows = rulesRes.error ? [] : (rulesRes.data ?? []);
    const activeRuleRow = ruleRows.find((row) => row.status === "active");
    const latestDraftRuleRow = ruleRows.find((row) => row.status === "draft");
    const resolvedRuleRow = activeRuleRow ?? latestDraftRuleRow;
    const rule = resolvedRuleRow
      ? mapLoyaltyRuleRow(resolvedRuleRow)
      : DRAFT_LOYALTY_RULE_D004;

    const rewardRow = rewardsRes.error
      ? null
      : ((rewardsRes.data ?? [])[0] ?? null);
    const merchReward = rewardRow ? mapRewardRow(rewardRow) : null;

    const items = filterPublicMerchItems(
      itemsRes.data ?? [],
      variantsRes.error ? [] : (variantsRes.data ?? []),
      merchReward,
      rule,
    );

    return {
      items,
      merchReward,
      rule,
    };
  } catch {
    return {
      items: [],
      merchReward: null,
      rule: DRAFT_LOYALTY_RULE_D004,
    };
  }
}

/**
 * Adjusts inventory stock for a merchandise variant via `public.adjust_variant_stock`.
 * Strictly restricted to `manager` and `admin` roles with idempotency & audit logging.
 */
export async function adjustVariantStockForManager(
  input: AdjustVariantStockInput,
  deps?: MerchServerDeps,
): Promise<MerchActionResult<AdjustVariantStockResult>> {
  const parsed = adjustVariantStockInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid stock adjustment input",
      ),
    };
  }

  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(["manager", "admin"]);
  if (!hasManagerOrAdminRole(ctx.staffRoles)) {
    return {
      ok: false,
      error: unauthorizedError(
        "Manager or Admin role is required to adjust inventory.",
      ),
    };
  }

  const supabase = await getClient();
  const rpcClient = supabase as unknown as MerchStockRpcClient;
  const { data, error } = await rpcClient.rpc("adjust_variant_stock", {
    p_variant_id: parsed.data.variantId,
    p_movement_type: parsed.data.movementType,
    p_quantity_delta: parsed.data.quantityDelta,
    p_reason: parsed.data.reason,
    p_idempotency_key: parsed.data.idempotencyKey,
    p_sale_id: parsed.data.saleId ?? null,
  });

  if (error) {
    return { ok: false, error: mapMerchError(error) };
  }

  if (
    !isPlainRecord(data) ||
    typeof data.movement_id !== "number" ||
    typeof data.variant_id !== "number" ||
    typeof data.stock_after !== "number"
  ) {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Invalid stock adjustment response from server.",
      },
    };
  }

  return {
    ok: true,
    data: {
      movementId: data.movement_id,
      variantId: data.variant_id,
      sku: typeof data.sku === "string" ? data.sku : null,
      stockAfter: data.stock_after,
      idempotentReplay: Boolean(data.idempotent_replay),
    },
  };
}
