import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MemberContext, StaffRoleName } from "@/lib/auth/session";
import type { CatalogItemRow } from "@/lib/catalog/public";
import {
  DRAFT_LOYALTY_RULE_D004,
  DRAFT_REWARDS_D004,
  evaluateRewardEligibility,
} from "@/lib/loyalty/rules";
import {
  adjustVariantStockInputSchema,
  type AdjustVariantStockInput,
} from "@/lib/merch/schemas";
import {
  adjustVariantStockForManager,
  filterPublicMerchItems,
  type MerchSupabaseClient,
  type MerchVariantRow,
} from "@/lib/merch/server";
import type { Tables } from "@/lib/supabase/database.types";

const { revalidatePathMock, requireStaffRoleMock, createClientMock } =
  vi.hoisted(() => ({
    revalidatePathMock: vi.fn(),
    requireStaffRoleMock: vi.fn(),
    createClientMock: vi.fn(),
  }));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@/lib/auth/session", () => ({
  requireStaffRole: requireStaffRoleMock,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: createClientMock,
}));

import { adjustVariantStockAction } from "@/app/actions/merch";

const CAFE_10DH = DRAFT_REWARDS_D004.find((r) => r.code === "CAFE_10DH")!;
const MERCH_30DH = DRAFT_REWARDS_D004.find((r) => r.code === "MERCH_30DH")!;

function makeMemberContext(
  role: StaffRoleName | null,
  options?: { isActive?: boolean; storeId?: number | null },
): MemberContext {
  const now = "2026-12-29T00:00:00Z";
  const staffRoles: Tables<"staff_roles">[] =
    role === null
      ? []
      : [
          {
            id: 1,
            user_id: "00000000-0000-0000-0000-000000000001",
            store_id: options?.storeId ?? 1,
            role,
            is_active: options?.isActive ?? true,
            granted_by: null,
            created_at: now,
            updated_at: now,
          },
        ];

  return {
    userId: "00000000-0000-0000-0000-000000000001",
    email: "manager@demo.ma",
    profile: {
      id: "00000000-0000-0000-0000-000000000001",
      full_name: "Alex Morgan",
      phone: null,
      preferred_locale: "fr",
      birthday_month: null,
      birthday_day: null,
      created_at: now,
      updated_at: now,
    },
    membership: {
      id: 10,
      user_id: "00000000-0000-0000-0000-000000000001",
      member_code: "FROG-TEST01",
      status: "active",
      tier_label: "member",
      joined_at: now,
      updated_at: now,
    },
    loyaltyAccount: {
      id: 10,
      membership_id: 10,
      points_available: 80,
      points_held: 0,
      lifetime_points_earned: 80,
      spend_carry_centimes: 0,
      negative_debt_points: 0,
      updated_at: now,
    },
    staffRoles,
  };
}

function makeCatalogItem(
  overrides: Partial<CatalogItemRow> & Pick<CatalogItemRow, "id" | "slug">,
): CatalogItemRow {
  return {
    category_id: 100,
    scope: "merch",
    name_fr: "Article Merch",
    name_en: "Merch Item",
    description_fr: "Description FR",
    description_en: "Description EN",
    price_centimes: 18000,
    status: "published",
    is_available: true,
    is_house_signature: false,
    is_reward_eligible: true,
    tags: [],
    image_path: null,
    sort_order: 10,
    ...overrides,
  };
}

function makeVariant(
  overrides: Partial<MerchVariantRow> &
    Pick<MerchVariantRow, "id" | "item_id" | "sku">,
): MerchVariantRow {
  return {
    label_fr: "Taille M",
    label_en: "Size M",
    price_override_centimes: null,
    track_inventory: true,
    stock_quantity: 5,
    is_available: true,
    sort_order: 10,
    ...overrides,
  };
}

const VALID_STOCK_INPUT: AdjustVariantStockInput = {
  variantId: 42,
  movementType: "restock",
  quantityDelta: 10,
  reason: "Livraison fournisseur Casablanca",
  idempotencyKey: "restock-var42-20261229-01",
};

describe("filterPublicMerchItems (D006 & D004)", () => {
  it("excludes draft demo items, null-priced items, and non-merch scopes", () => {
    const items: CatalogItemRow[] = [
      makeCatalogItem({
        id: 1,
        slug: "demo-zero-hops-tee",
        name_fr: "[DEMO] T-Shirt Zero Hops Given",
        name_en: "[DEMO] Zero Hops Given Tee",
        price_centimes: null,
        status: "draft",
        tags: ["demo"],
      }),
      makeCatalogItem({
        id: 2,
        slug: "unpriced-published-merch",
        price_centimes: null,
        status: "published",
      }),
      makeCatalogItem({
        id: 3,
        slug: "pistachio-frog",
        scope: "drink",
        price_centimes: 4500,
        status: "published",
      }),
      makeCatalogItem({
        id: 4,
        slug: "the-italian",
        scope: "food",
        price_centimes: 5800,
        status: "published",
      }),
      makeCatalogItem({
        id: 5,
        slug: "archived-hoodie",
        price_centimes: 35000,
        status: "archived",
      }),
      makeCatalogItem({
        id: 6,
        slug: "frog-heavyweight-tee",
        name_fr: "T-Shirt FROG Heavyweight",
        name_en: "FROG Heavyweight Tee",
        price_centimes: 22000,
        status: "published",
        sort_order: 20,
      }),
      makeCatalogItem({
        id: 7,
        slug: "frog-tote-bag",
        name_fr: "Tote Bag FROG",
        name_en: "FROG Tote Bag",
        price_centimes: 12000,
        status: "published",
        sort_order: 10,
      }),
    ];

    const variants: MerchVariantRow[] = [
      makeVariant({
        id: 101,
        item_id: 6,
        sku: "FROG-TEE-L",
        label_fr: "L",
        label_en: "L",
        price_override_centimes: 24000,
        track_inventory: true,
        stock_quantity: 0,
        sort_order: 20,
      }),
      makeVariant({
        id: 100,
        item_id: 6,
        sku: "FROG-TEE-M",
        label_fr: "M",
        label_en: "M",
        price_override_centimes: null,
        track_inventory: true,
        stock_quantity: 4,
        sort_order: 10,
      }),
      makeVariant({
        id: 102,
        item_id: 6,
        sku: "FROG-TEE-HIDDEN",
        is_available: false,
        stock_quantity: 9,
        sort_order: 5,
      }),
      makeVariant({
        id: 200,
        item_id: 7,
        sku: "FROG-TOTE-OS",
        label_fr: "Taille unique",
        label_en: "One Size",
        track_inventory: false,
        stock_quantity: 0,
        sort_order: 10,
      }),
    ];

    const result = filterPublicMerchItems(
      items,
      variants,
      MERCH_30DH,
      DRAFT_LOYALTY_RULE_D004,
    );

    expect(result).toHaveLength(2);
    // Sorted by sort_order then id: tote bag (10) before tee (20)
    expect(result[0].slug).toBe("frog-tote-bag");
    expect(result[0].priceCentimes).toBe(12000);
    // 120 DH < 150 DH minimum for MERCH_30DH -> not eligible
    expect(result[0].merchDiscountEligible).toBe(false);
    expect(result[0].variants).toHaveLength(1);
    expect(result[0].variants[0].effectivePriceCentimes).toBe(12000);
    // track_inventory = false -> always inStock even if stock_quantity === 0
    expect(result[0].variants[0].inStock).toBe(true);
    expect(result[0].inStock).toBe(true);

    expect(result[1].slug).toBe("frog-heavyweight-tee");
    expect(result[1].priceCentimes).toBe(22000);
    // 220 DH >= 150 DH minimum for MERCH_30DH -> eligible
    expect(result[1].merchDiscountEligible).toBe(true);
    // Unavailable variant excluded; remaining sorted by sort_order
    expect(result[1].variants.map((v) => v.sku)).toEqual([
      "FROG-TEE-M",
      "FROG-TEE-L",
    ]);
    expect(result[1].variants[0].effectivePriceCentimes).toBe(22000);
    expect(result[1].variants[0].inStock).toBe(true);
    expect(result[1].variants[1].effectivePriceCentimes).toBe(24000);
    expect(result[1].variants[1].inStock).toBe(false);
    expect(result[1].inStock).toBe(true);
  });

  it("marks merchDiscountEligible as false when item is not reward eligible or exactly below 150 DH", () => {
    const items: CatalogItemRow[] = [
      makeCatalogItem({
        id: 10,
        slug: "exact-threshold-cap",
        price_centimes: 15000,
        is_reward_eligible: true,
      }),
      makeCatalogItem({
        id: 11,
        slug: "below-threshold-mug",
        price_centimes: 14900,
        is_reward_eligible: true,
      }),
      makeCatalogItem({
        id: 12,
        slug: "excluded-collab-jacket",
        price_centimes: 45000,
        is_reward_eligible: false,
      }),
    ];

    const result = filterPublicMerchItems(
      items,
      [],
      MERCH_30DH,
      DRAFT_LOYALTY_RULE_D004,
    );

    expect(result.find((i) => i.slug === "exact-threshold-cap")?.merchDiscountEligible).toBe(true);
    expect(result.find((i) => i.slug === "below-threshold-mug")?.merchDiscountEligible).toBe(false);
    expect(result.find((i) => i.slug === "excluded-collab-jacket")?.merchDiscountEligible).toBe(false);
  });
});

describe("Loyalty category isolation (shared engine)", () => {
  it("rejects CAFE_10DH on a merch-only basket", () => {
    const res = evaluateRewardEligibility({
      reward: CAFE_10DH,
      pointsAvailable: 100,
      eligibleCafeCentimes: 0,
      eligibleMerchCentimes: 22000,
      rule: DRAFT_LOYALTY_RULE_D004,
    });

    expect(res.eligible).toBe(false);
    expect(res.reasons).toContain("ineligible_category");
  });

  it("rejects MERCH_30DH on a cafe-only basket", () => {
    const res = evaluateRewardEligibility({
      reward: MERCH_30DH,
      pointsAvailable: 100,
      eligibleCafeCentimes: 22000,
      eligibleMerchCentimes: 0,
      rule: DRAFT_LOYALTY_RULE_D004,
    });

    expect(res.eligible).toBe(false);
    expect(res.reasons).toContain("ineligible_category");
  });
});

describe("adjustVariantStockInputSchema Zod validation", () => {
  it("rejects quantityDelta === 0", () => {
    const parsed = adjustVariantStockInputSchema.safeParse({
      ...VALID_STOCK_INPUT,
      quantityDelta: 0,
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects reason shorter than 3 trimmed characters", () => {
    const parsed = adjustVariantStockInputSchema.safeParse({
      ...VALID_STOCK_INPUT,
      reason: " ok ",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects idempotencyKey shorter than 4 trimmed characters", () => {
    const parsed = adjustVariantStockInputSchema.safeParse({
      ...VALID_STOCK_INPUT,
      idempotencyKey: " 123 ",
    });
    expect(parsed.success).toBe(false);
  });

  it("accepts negative delta for sale/adjustment with valid fields", () => {
    const parsed = adjustVariantStockInputSchema.safeParse({
      ...VALID_STOCK_INPUT,
      movementType: "sale",
      quantityDelta: -2,
      saleId: 99,
    });
    expect(parsed.success).toBe(true);
  });
});

describe("adjustVariantStockForManager RBAC & transactional RPC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks member and barista roles with 42501 unauthorized and zero RPC calls", async () => {
    const rpcMock = vi.fn();
    const fakeClient = { rpc: rpcMock } as unknown as MerchSupabaseClient;

    for (const role of [null, "barista"] as const) {
      const result = await adjustVariantStockForManager(VALID_STOCK_INPUT, {
        requireStaffRole: vi.fn().mockResolvedValue(makeMemberContext(role)),
        createClient: vi.fn().mockResolvedValue(fakeClient),
      });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("unauthorized");
        expect(result.error.sqlstate).toBe("42501");
      }
    }

    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("blocks inactive manager role with 42501 unauthorized and zero RPC calls", async () => {
    const rpcMock = vi.fn();
    const fakeClient = { rpc: rpcMock } as unknown as MerchSupabaseClient;

    const result = await adjustVariantStockForManager(VALID_STOCK_INPUT, {
      requireStaffRole: vi
        .fn()
        .mockResolvedValue(makeMemberContext("manager", { isActive: false })),
      createClient: vi.fn().mockResolvedValue(fakeClient),
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("unauthorized");
      expect(result.error.sqlstate).toBe("42501");
    }
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("calls adjust_variant_stock RPC with exact parameters for manager", async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: {
        movement_id: 501,
        variant_id: 42,
        sku: "FROG-TEE-M",
        stock_after: 15,
        idempotent_replay: false,
      },
      error: null,
    });
    const fakeClient = { rpc: rpcMock } as unknown as MerchSupabaseClient;

    const result = await adjustVariantStockForManager(VALID_STOCK_INPUT, {
      requireStaffRole: vi.fn().mockResolvedValue(makeMemberContext("manager")),
      createClient: vi.fn().mockResolvedValue(fakeClient),
    });

    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(rpcMock).toHaveBeenCalledWith("adjust_variant_stock", {
      p_variant_id: 42,
      p_movement_type: "restock",
      p_quantity_delta: 10,
      p_reason: "Livraison fournisseur Casablanca",
      p_idempotency_key: "restock-var42-20261229-01",
      p_sale_id: null,
    });

    expect(result).toEqual({
      ok: true,
      data: {
        movementId: 501,
        variantId: 42,
        sku: "FROG-TEE-M",
        stockAfter: 15,
        idempotentReplay: false,
      },
    });
  });

  it("handles idempotent replay cleanly for admin", async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: {
        movement_id: 501,
        variant_id: 42,
        stock_after: 15,
        idempotent_replay: true,
      },
      error: null,
    });
    const fakeClient = { rpc: rpcMock } as unknown as MerchSupabaseClient;

    const result = await adjustVariantStockForManager(VALID_STOCK_INPUT, {
      requireStaffRole: vi.fn().mockResolvedValue(makeMemberContext("admin")),
      createClient: vi.fn().mockResolvedValue(fakeClient),
    });

    expect(result).toEqual({
      ok: true,
      data: {
        movementId: 501,
        variantId: 42,
        sku: null,
        stockAfter: 15,
        idempotentReplay: true,
      },
    });
  });

  it("maps P0001 insufficient stock error cleanly without leaking raw SQL details", async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: null,
      error: {
        code: "P0001",
        message: "Insufficient stock: cannot go negative (internal detail xyz)",
      },
    });
    const fakeClient = { rpc: rpcMock } as unknown as MerchSupabaseClient;

    const result = await adjustVariantStockForManager(
      {
        ...VALID_STOCK_INPUT,
        movementType: "adjustment",
        quantityDelta: -50,
      },
      {
        requireStaffRole: vi.fn().mockResolvedValue(makeMemberContext("manager")),
        createClient: vi.fn().mockResolvedValue(fakeClient),
      },
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("business_rule");
      expect(result.error.sqlstate).toBe("P0001");
      expect(result.error.message).not.toContain("internal detail xyz");
    }
  });
});

describe("adjustVariantStockAction Server Action revalidation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("revalidates /merch and /admin on success", async () => {
    requireStaffRoleMock.mockResolvedValue(makeMemberContext("admin"));
    createClientMock.mockResolvedValue({
      rpc: vi.fn().mockResolvedValue({
        data: {
          movement_id: 700,
          variant_id: 42,
          sku: "FROG-TEE-M",
          stock_after: 20,
          idempotent_replay: false,
        },
        error: null,
      }),
    });

    const result = await adjustVariantStockAction(VALID_STOCK_INPUT);

    expect(result.ok).toBe(true);
    expect(revalidatePathMock).toHaveBeenCalledWith("/merch");
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin");
  });

  it("does not revalidate paths when RPC returns an error", async () => {
    requireStaffRoleMock.mockResolvedValue(makeMemberContext("manager"));
    createClientMock.mockResolvedValue({
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { code: "P0001", message: "Insufficient stock" },
      }),
    });

    const result = await adjustVariantStockAction({
      ...VALID_STOCK_INPUT,
      quantityDelta: -999,
    });

    expect(result.ok).toBe(false);
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });
});
