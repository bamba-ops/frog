import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MemberContext, StaffRoleName } from "@/lib/auth/session";
import type { Tables } from "@/lib/supabase/database.types";
import {
  adminCatalogCategoryInputSchema,
  adminCatalogItemInputSchema,
  setCatalogItemAvailabilityForAdmin,
  upsertCatalogCategoryForAdmin,
  upsertCatalogItemForAdmin,
  type AdminCatalogCategoryInput,
  type AdminCatalogItemInput,
  type AdminCatalogSupabaseClient,
} from "@/lib/catalog/admin";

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

import {
  setCatalogItemAvailabilityAction,
  upsertCatalogCategoryAction,
  upsertCatalogItemAction,
} from "@/app/actions/catalog";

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
            store_id: options?.storeId ?? null,
            role,
            is_active: options?.isActive ?? true,
            granted_by: null,
            created_at: now,
            updated_at: now,
          },
        ];

  return {
    userId: "00000000-0000-0000-0000-000000000001",
    email: "admin@demo.ma",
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
      points_available: 40,
      points_held: 0,
      lifetime_points_earned: 40,
      spend_carry_centimes: 0,
      negative_debt_points: 0,
      updated_at: now,
    },
    staffRoles,
  };
}

const VALID_CATEGORY_INPUT: AdminCatalogCategoryInput = {
  slug: "signatures-frog",
  scope: "drink",
  nameFr: "Signatures FROG",
  nameEn: "FROG Signatures",
  sortOrder: 30,
  isActive: true,
  reason: "Update signatures display order",
};

const VALID_ITEM_INPUT: AdminCatalogItemInput = {
  categoryId: 10,
  slug: "pistachio-frog",
  scope: "drink",
  nameFr: "Pistachio Frog",
  nameEn: "Pistachio Frog",
  descriptionFr: "Double espresso, lait, crème de pistache.",
  descriptionEn: "Double espresso, milk, pistachio cream.",
  priceCentimes: 4500,
  status: "published",
  isAvailable: true,
  isRewardEligible: true,
  isHouseSignature: true,
  tags: ["signature"],
  sortOrder: 10,
  reason: "Publish confirmed signature drink",
};

describe("Admin Catalog Zod validation (D006)", () => {
  it("rejects publishing an item with null or zero priceCentimes", () => {
    const nullPrice = adminCatalogItemInputSchema.safeParse({
      ...VALID_ITEM_INPUT,
      priceCentimes: null,
      status: "published",
    });
    expect(nullPrice.success).toBe(false);

    const zeroPrice = adminCatalogItemInputSchema.safeParse({
      ...VALID_ITEM_INPUT,
      priceCentimes: 0,
      status: "published",
    });
    expect(zeroPrice.success).toBe(false);
  });

  it("allows draft and archived items without a price", () => {
    const draft = adminCatalogItemInputSchema.safeParse({
      ...VALID_ITEM_INPUT,
      slug: "pink-pond",
      priceCentimes: null,
      status: "draft",
    });
    expect(draft.success).toBe(true);

    const archived = adminCatalogItemInputSchema.safeParse({
      ...VALID_ITEM_INPUT,
      slug: "retired-drink",
      priceCentimes: null,
      status: "archived",
    });
    expect(archived.success).toBe(true);
  });

  it("rejects invalid slugs on categories and items", () => {
    for (const badSlug of [
      "A",
      "Upper-Case",
      "has spaces",
      "-leading-dash",
      "trailing-dash-",
      "double--dash",
      "bad_underscore",
    ]) {
      expect(
        adminCatalogCategoryInputSchema.safeParse({
          ...VALID_CATEGORY_INPUT,
          slug: badSlug,
        }).success,
      ).toBe(false);

      expect(
        adminCatalogItemInputSchema.safeParse({
          ...VALID_ITEM_INPUT,
          slug: badSlug,
        }).success,
      ).toBe(false);
    }
  });

  it("rejects negative or floating-point priceCentimes", () => {
    expect(
      adminCatalogItemInputSchema.safeParse({
        ...VALID_ITEM_INPUT,
        priceCentimes: -500,
        status: "draft",
      }).success,
    ).toBe(false);

    expect(
      adminCatalogItemInputSchema.safeParse({
        ...VALID_ITEM_INPUT,
        priceCentimes: 45.5,
        status: "published",
      }).success,
    ).toBe(false);
  });
});

describe("Admin Catalog RBAC enforcement", () => {
  const unauthorizedRoles: Array<{ label: string; role: StaffRoleName | null }> =
    [
      { label: "member", role: null },
      { label: "barista", role: "barista" },
      { label: "manager", role: "manager" },
    ];

  for (const { label, role } of unauthorizedRoles) {
    it(`blocks ${label} with 42501/unauthorized without calling any RPC`, async () => {
      const rpcMock = vi.fn();
      const deps = {
        requireStaffRole: vi
          .fn()
          .mockResolvedValue(makeMemberContext(role, { storeId: 1 })),
        createClient: vi
          .fn()
          .mockResolvedValue({ rpc: rpcMock } as unknown as AdminCatalogSupabaseClient),
      };

      const catRes = await upsertCatalogCategoryForAdmin(
        VALID_CATEGORY_INPUT,
        deps,
      );
      expect(catRes.ok).toBe(false);
      if (!catRes.ok) {
        expect(catRes.error.code).toBe("unauthorized");
        expect(catRes.error.sqlstate).toBe("42501");
      }

      const itemRes = await upsertCatalogItemForAdmin(VALID_ITEM_INPUT, deps);
      expect(itemRes.ok).toBe(false);
      if (!itemRes.ok) {
        expect(itemRes.error.code).toBe("unauthorized");
        expect(itemRes.error.sqlstate).toBe("42501");
      }

      const availRes = await setCatalogItemAvailabilityForAdmin(
        { itemId: 101, isAvailable: false, reason: "Out of stock" },
        deps,
      );
      expect(availRes.ok).toBe(false);
      if (!availRes.ok) {
        expect(availRes.error.code).toBe("unauthorized");
        expect(availRes.error.sqlstate).toBe("42501");
      }

      expect(rpcMock).not.toHaveBeenCalled();
    });
  }
});

describe("Admin Catalog RPC calls and Server Actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows admin to upsert category, upsert item, and toggle availability with exact RPC parameters", async () => {
    const rpcMock = vi
      .fn()
      .mockResolvedValueOnce({
        data: {
          id: 10,
          slug: "signatures-frog",
          scope: "drink",
          name_fr: "Signatures FROG",
          name_en: "FROG Signatures",
          sort_order: 30,
          is_active: true,
          created_at: "2026-12-29T00:00:00Z",
          updated_at: "2026-12-29T00:05:00Z",
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          id: 101,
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
          is_reward_eligible: true,
          is_house_signature: true,
          tags: ["signature"],
          image_path: null,
          sort_order: 10,
          created_at: "2026-12-29T00:00:00Z",
          updated_at: "2026-12-29T00:05:00Z",
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          id: 101,
          slug: "pistachio-frog",
          is_available: false,
        },
        error: null,
      });

    const deps = {
      requireStaffRole: vi.fn().mockResolvedValue(makeMemberContext("admin")),
      createClient: vi
        .fn()
        .mockResolvedValue({ rpc: rpcMock } as unknown as AdminCatalogSupabaseClient),
    };

    const catRes = await upsertCatalogCategoryForAdmin(
      VALID_CATEGORY_INPUT,
      deps,
    );
    expect(catRes.ok).toBe(true);
    if (catRes.ok) {
      expect(catRes.data.id).toBe(10);
      expect(catRes.data.slug).toBe("signatures-frog");
    }
    expect(rpcMock).toHaveBeenNthCalledWith(1, "admin_upsert_catalog_category", {
      p_id: null,
      p_slug: "signatures-frog",
      p_scope: "drink",
      p_name_fr: "Signatures FROG",
      p_name_en: "FROG Signatures",
      p_sort_order: 30,
      p_is_active: true,
      p_reason: "Update signatures display order",
    });

    const itemRes = await upsertCatalogItemForAdmin(VALID_ITEM_INPUT, deps);
    expect(itemRes.ok).toBe(true);
    if (itemRes.ok) {
      expect(itemRes.data.id).toBe(101);
      expect(itemRes.data.priceCentimes).toBe(4500);
      expect(itemRes.data.status).toBe("published");
    }
    expect(rpcMock).toHaveBeenNthCalledWith(2, "admin_upsert_catalog_item", {
      p_id: null,
      p_category_id: 10,
      p_slug: "pistachio-frog",
      p_scope: "drink",
      p_name_fr: "Pistachio Frog",
      p_name_en: "Pistachio Frog",
      p_description_fr: "Double espresso, lait, crème de pistache.",
      p_description_en: "Double espresso, milk, pistachio cream.",
      p_price_centimes: 4500,
      p_status: "published",
      p_is_available: true,
      p_is_reward_eligible: true,
      p_is_house_signature: true,
      p_tags: ["signature"],
      p_sort_order: 10,
      p_reason: "Publish confirmed signature drink",
    });

    const availRes = await setCatalogItemAvailabilityForAdmin(
      { itemId: 101, isAvailable: false, reason: "Sold out for the evening" },
      deps,
    );
    expect(availRes.ok).toBe(true);
    if (availRes.ok) {
      expect(availRes.data).toEqual({
        id: 101,
        slug: "pistachio-frog",
        isAvailable: false,
      });
    }
    expect(rpcMock).toHaveBeenNthCalledWith(
      3,
      "admin_set_catalog_item_availability",
      {
        p_item_id: 101,
        p_is_available: false,
        p_reason: "Sold out for the evening",
      },
    );
  });

  it("revalidates /menu, /merch, and /admin after successful Server Actions", async () => {
    const rpcMock = vi
      .fn()
      .mockResolvedValueOnce({
        data: {
          id: 10,
          slug: "signatures-frog",
          scope: "drink",
          name_fr: "Signatures FROG",
          name_en: "FROG Signatures",
          sort_order: 30,
          is_active: true,
          created_at: "2026-12-29T00:00:00Z",
          updated_at: "2026-12-29T00:05:00Z",
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          id: 101,
          category_id: 10,
          slug: "pistachio-frog",
          scope: "drink",
          name_fr: "Pistachio Frog",
          name_en: "Pistachio Frog",
          description_fr: null,
          description_en: null,
          price_centimes: 4500,
          status: "published",
          is_available: true,
          is_reward_eligible: true,
          is_house_signature: true,
          tags: ["signature"],
          image_path: null,
          sort_order: 10,
          created_at: "2026-12-29T00:00:00Z",
          updated_at: "2026-12-29T00:05:00Z",
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          id: 101,
          slug: "pistachio-frog",
          is_available: false,
        },
        error: null,
      });

    requireStaffRoleMock.mockResolvedValue(makeMemberContext("admin"));
    createClientMock.mockResolvedValue({ rpc: rpcMock });

    const r1 = await upsertCatalogCategoryAction(VALID_CATEGORY_INPUT);
    expect(r1.ok).toBe(true);
    expect(revalidatePathMock).toHaveBeenCalledWith("/menu");
    expect(revalidatePathMock).toHaveBeenCalledWith("/merch");
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin");

    revalidatePathMock.mockClear();

    const r2 = await upsertCatalogItemAction(VALID_ITEM_INPUT);
    expect(r2.ok).toBe(true);
    expect(revalidatePathMock).toHaveBeenCalledWith("/menu");
    expect(revalidatePathMock).toHaveBeenCalledWith("/merch");
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin");

    revalidatePathMock.mockClear();

    const r3 = await setCatalogItemAvailabilityAction({
      itemId: 101,
      isAvailable: false,
    });
    expect(r3.ok).toBe(true);
    expect(revalidatePathMock).toHaveBeenCalledWith("/menu");
    expect(revalidatePathMock).toHaveBeenCalledWith("/merch");
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin");
  });

  it("does not revalidate paths when a Server Action fails validation or RBAC", async () => {
    requireStaffRoleMock.mockResolvedValue(makeMemberContext("manager"));
    createClientMock.mockResolvedValue({ rpc: vi.fn() });

    const res = await upsertCatalogItemAction({
      ...VALID_ITEM_INPUT,
      priceCentimes: null,
      status: "published",
    });
    expect(res.ok).toBe(false);
    expect(revalidatePathMock).not.toHaveBeenCalled();

    const resRbac = await setCatalogItemAvailabilityAction({
      itemId: 101,
      isAvailable: false,
    });
    expect(resRbac.ok).toBe(false);
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });
});
