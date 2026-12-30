import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MemberContext, StaffRoleName } from "@/lib/auth/session";
import type { Tables } from "@/lib/supabase/database.types";
import {
  adminCreateStaffUserInputSchema,
  adminExportCndpInputSchema,
  adminMemberLedgerInputSchema,
  adminSetStaffRoleInputSchema,
  adminUpsertEventInputSchema,
  eventImagePathSchema,
  type AdminCreateStaffUserInput,
  type AdminExportCndpInput,
  type AdminSetStaffRoleInput,
  type AdminUpsertEventInput,
} from "@/lib/admin/schemas";
import {
  computeAdminOverviewKpis,
  createStaffUserForAdmin,
  exportMemberCndpDataForAdmin,
  getAdminAuditSnapshot,
  getAdminEventsSnapshot,
  getAdminGovernanceSnapshot,
  getAdminMemberAuditLedger,
  getAdminMembersDeskExtras,
  getAdminMembersSnapshot,
  getAdminOverviewRichData,
  getAdminOverviewSnapshot,
  mapAdminError,
  setStaffRoleForAdmin,
  upsertEventForAdmin,
  type AdminSupabaseClient,
} from "@/lib/admin/server";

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
  createStaffUserAction,
  exportMemberCndpAction,
  getAdminMemberLedgerAction,
  processAdminRefundAction,
  setStaffRoleAction,
  uploadAdminEventImageAction,
  upsertAdminEventAction,
} from "@/app/actions/admin";

const TARGET_USER_ID = "00000000-0000-4000-8000-000000000042";
const ADMIN_USER_ID = "00000000-0000-4000-8000-000000000001";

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
            user_id: ADMIN_USER_ID,
            store_id: options?.storeId ?? null,
            role,
            is_active: options?.isActive ?? true,
            granted_by: null,
            created_at: now,
            updated_at: now,
          },
        ];

  return {
    userId: ADMIN_USER_ID,
    email: "admin@demo.ma",
    profile: {
      id: ADMIN_USER_ID,
      full_name: "Alex Morgan",
      phone: "+212612345678",
      preferred_locale: "fr",
      birthday_month: null,
      birthday_day: null,
      created_at: now,
      updated_at: now,
    },
    membership: {
      id: 10,
      user_id: ADMIN_USER_ID,
      member_code: "FROG-TEST01",
      status: "active",
      tier_label: "member",
      joined_at: now,
      updated_at: now,
    },
    loyaltyAccount: {
      id: 10,
      membership_id: 10,
      points_available: 60,
      points_held: 0,
      lifetime_points_earned: 120,
      spend_carry_centimes: 500,
      negative_debt_points: 0,
      updated_at: now,
    },
    staffRoles,
  };
}

const VALID_STAFF_ROLE_INPUT: AdminSetStaffRoleInput = {
  userId: TARGET_USER_ID,
  storeId: 1,
  role: "manager",
  isActive: true,
  reason: "Promote Gauthier shift lead to manager",
};

const VALID_CNDP_EXPORT_INPUT: AdminExportCndpInput = {
  userId: TARGET_USER_ID,
  reason: "Member CNDP access request #2026-01",
};

describe("computeAdminOverviewKpis (strict DB-derived KPIs)", () => {
  it("returns strictly zeros on empty input with zero fabricated values", () => {
    const kpis = computeAdminOverviewKpis({
      membersCount: 0,
      activeMembersCount: 0,
      sales: [],
      ledgerEntries: [],
      unreconciledManualSalesCount: 0,
      publishedEventsCount: 0,
    });

    expect(kpis).toEqual({
      totalMembers: 0,
      activeMembers: 0,
      completedSalesCount: 0,
      netSalesCentimes: 0,
      totalPointsEarned: 0,
      totalPointsRedeemed: 0,
      unreconciledManualSalesCount: 0,
      publishedEventsCount: 0,
    });
  });

  it("aggregates exact centimes and points while ignoring voided and refunded sales", () => {
    const kpis = computeAdminOverviewKpis({
      membersCount: 12,
      activeMembersCount: 10,
      sales: [
        { status: "completed", netPaidCentimes: 4500 },
        { status: "partially_refunded", netPaidCentimes: 7000 },
        { status: "voided", netPaidCentimes: 9900 },
        { status: "refunded", netPaidCentimes: 3500 },
      ],
      ledgerEntries: [
        { entryType: "earn", pointsDelta: 4 },
        { entryType: "earn", pointsDelta: 7 },
        { entryType: "redeem", pointsDelta: -20 },
        { entryType: "refund_reversal", pointsDelta: -2 },
        { entryType: "redemption_restore", pointsDelta: 20 },
      ],
      unreconciledManualSalesCount: 3,
      publishedEventsCount: 2,
    });

    expect(kpis).toEqual({
      totalMembers: 12,
      activeMembers: 10,
      completedSalesCount: 2,
      netSalesCentimes: 11500,
      totalPointsEarned: 11,
      totalPointsRedeemed: 20,
      unreconciledManualSalesCount: 3,
      publishedEventsCount: 2,
    });
  });
});

describe("Admin Zod v4 schema validation", () => {
  it("rejects invalid UUIDs and short reasons on adminSetStaffRoleInputSchema", () => {
    expect(
      adminSetStaffRoleInputSchema.safeParse({
        ...VALID_STAFF_ROLE_INPUT,
        userId: "not-a-uuid",
      }).success,
    ).toBe(false);

    expect(
      adminSetStaffRoleInputSchema.safeParse({
        ...VALID_STAFF_ROLE_INPUT,
        reason: "ok",
      }).success,
    ).toBe(false);

    expect(
      adminSetStaffRoleInputSchema.safeParse({
        ...VALID_STAFF_ROLE_INPUT,
        reason: "   ",
      }).success,
    ).toBe(false);

    expect(
      adminSetStaffRoleInputSchema.safeParse({
        ...VALID_STAFF_ROLE_INPUT,
        storeId: 0,
      }).success,
    ).toBe(false);

    expect(
      adminSetStaffRoleInputSchema.safeParse({
        ...VALID_STAFF_ROLE_INPUT,
        storeId: null,
      }).success,
    ).toBe(true);
  });

  it("rejects invalid UUIDs and short reasons on adminExportCndpInputSchema", () => {
    expect(
      adminExportCndpInputSchema.safeParse({
        userId: "invalid-uuid",
        reason: "Valid CNDP export request",
      }).success,
    ).toBe(false);

    expect(
      adminExportCndpInputSchema.safeParse({
        userId: TARGET_USER_ID,
        reason: "ab",
      }).success,
    ).toBe(false);

    expect(
      adminExportCndpInputSchema.safeParse(VALID_CNDP_EXPORT_INPUT).success,
    ).toBe(true);
  });

  it("validates positive integer membershipId on adminMemberLedgerInputSchema", () => {
    expect(
      adminMemberLedgerInputSchema.safeParse({ membershipId: 0 }).success,
    ).toBe(false);
    expect(
      adminMemberLedgerInputSchema.safeParse({ membershipId: -4 }).success,
    ).toBe(false);
    expect(
      adminMemberLedgerInputSchema.safeParse({ membershipId: 1.5 }).success,
    ).toBe(false);
    expect(
      adminMemberLedgerInputSchema.safeParse({ membershipId: 42 }).success,
    ).toBe(true);
  });
});

describe("Admin RBAC enforcement", () => {
  const nonManagerRoles: Array<{ label: string; role: StaffRoleName | null }> =
    [
      { label: "member", role: null },
      { label: "barista", role: "barista" },
    ];

  for (const { label, role } of nonManagerRoles) {
    it(`blocks ${label} on all admin snapshots and governance actions without DB/RPC calls`, async () => {
      const fromMock = vi.fn();
      const rpcMock = vi.fn();
      const deps = {
        requireStaffRole: vi
          .fn()
          .mockResolvedValue(makeMemberContext(role, { storeId: 1 })),
        createClient: vi.fn().mockResolvedValue({
          from: fromMock,
          rpc: rpcMock,
        } as unknown as AdminSupabaseClient),
      };

      await expect(getAdminOverviewSnapshot(deps)).rejects.toThrow(
        /Manager or Admin role required/,
      );
      await expect(getAdminMembersSnapshot(deps)).rejects.toThrow(
        /Manager or Admin role required/,
      );
      await expect(getAdminAuditSnapshot(deps)).rejects.toThrow(
        /Manager or Admin role required/,
      );
      await expect(getAdminEventsSnapshot(deps)).rejects.toThrow(
        /Manager or Admin role required/,
      );
      await expect(getAdminGovernanceSnapshot(deps)).rejects.toThrow(
        /Admin role required/,
      );

      const roleRes = await setStaffRoleForAdmin(VALID_STAFF_ROLE_INPUT, deps);
      expect(roleRes.ok).toBe(false);
      if (!roleRes.ok) {
        expect(roleRes.error.code).toBe("unauthorized");
        expect(roleRes.error.sqlstate).toBe("42501");
      }

      const cndpRes = await exportMemberCndpDataForAdmin(
        VALID_CNDP_EXPORT_INPUT,
        deps,
      );
      expect(cndpRes.ok).toBe(false);
      if (!cndpRes.ok) {
        expect(cndpRes.error.code).toBe("unauthorized");
        expect(cndpRes.error.sqlstate).toBe("42501");
      }

      expect(fromMock).not.toHaveBeenCalled();
      expect(rpcMock).not.toHaveBeenCalled();
    });
  }

  it("blocks manager with 42501 and zero RPC calls on admin-only governance operations", async () => {
    const rpcMock = vi.fn();
    const fromMock = vi.fn();
    const deps = {
      requireStaffRole: vi
        .fn()
        .mockResolvedValue(makeMemberContext("manager", { storeId: 1 })),
      createClient: vi.fn().mockResolvedValue({
        from: fromMock,
        rpc: rpcMock,
      } as unknown as AdminSupabaseClient),
    };

    await expect(getAdminGovernanceSnapshot(deps)).rejects.toThrow(
      /Admin role required/,
    );

    const roleRes = await setStaffRoleForAdmin(VALID_STAFF_ROLE_INPUT, deps);
    expect(roleRes.ok).toBe(false);
    if (!roleRes.ok) {
      expect(roleRes.error.code).toBe("unauthorized");
      expect(roleRes.error.sqlstate).toBe("42501");
    }

    const cndpRes = await exportMemberCndpDataForAdmin(
      VALID_CNDP_EXPORT_INPUT,
      deps,
    );
    expect(cndpRes.ok).toBe(false);
    if (!cndpRes.ok) {
      expect(cndpRes.error.code).toBe("unauthorized");
      expect(cndpRes.error.sqlstate).toBe("42501");
    }

    expect(fromMock).not.toHaveBeenCalled();
    expect(rpcMock).not.toHaveBeenCalled();
  });
});

describe("Admin governance RPCs and Server Actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows admin to set staff role and export CNDP data with exact RPC parameters and zero token_hash", async () => {
    const rpcMock = vi
      .fn()
      .mockResolvedValueOnce({
        data: {
          id: 9,
          user_id: TARGET_USER_ID,
          store_id: 1,
          role: "manager",
          is_active: true,
          granted_by: ADMIN_USER_ID,
          created_at: "2026-12-29T01:00:00Z",
          updated_at: "2026-12-29T01:05:00Z",
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          exported_at: "2026-12-29T01:10:00Z",
          profile: {
            id: TARGET_USER_ID,
            full_name: "Samira Demo",
            phone: "+212600001234",
            preferred_locale: "fr",
          },
          consents: [
            {
              id: 1,
              consent_type: "terms_privacy",
              granted: true,
              policy_version: "2026-11",
            },
          ],
          membership: {
            id: 22,
            member_code: "FROG-DEMO22",
            status: "active",
            tier_label: "member",
          },
          loyalty_account: {
            id: 22,
            points_available: 30,
            points_held: 0,
            lifetime_points_earned: 50,
            spend_carry_centimes: 200,
            negative_debt_points: 0,
          },
          sales: [],
          loyalty_ledger: [],
          event_reservations: [],
        },
        error: null,
      });

    const deps = {
      requireStaffRole: vi.fn().mockResolvedValue(makeMemberContext("admin")),
      createClient: vi
        .fn()
        .mockResolvedValue({ rpc: rpcMock } as unknown as AdminSupabaseClient),
    };

    const roleRes = await setStaffRoleForAdmin(VALID_STAFF_ROLE_INPUT, deps);
    expect(roleRes.ok).toBe(true);
    if (roleRes.ok) {
      expect(roleRes.data.id).toBe(9);
      expect(roleRes.data.role).toBe("manager");
      expect(roleRes.data.grantedBy).toBe(ADMIN_USER_ID);
    }
    expect(rpcMock).toHaveBeenNthCalledWith(1, "admin_set_staff_role", {
      p_user_id: TARGET_USER_ID,
      p_store_id: 1,
      p_role: "manager",
      p_is_active: true,
      p_reason: "Promote Gauthier shift lead to manager",
    });

    const cndpRes = await exportMemberCndpDataForAdmin(
      VALID_CNDP_EXPORT_INPUT,
      deps,
    );
    expect(cndpRes.ok).toBe(true);
    if (cndpRes.ok) {
      expect(cndpRes.data.exportedAt).toBe("2026-12-29T01:10:00Z");
      expect(cndpRes.data.profile.full_name).toBe("Samira Demo");
      expect(JSON.stringify(cndpRes.data)).not.toContain("token_hash");
    }
    expect(rpcMock).toHaveBeenNthCalledWith(2, "admin_export_member_cndp_data", {
      p_user_id: TARGET_USER_ID,
      p_reason: "Member CNDP access request #2026-01",
    });
  });

  it("revalidates expected paths on successful Server Actions", async () => {
    const rpcMock = vi
      .fn()
      .mockResolvedValueOnce({
        data: {
          id: 9,
          user_id: TARGET_USER_ID,
          store_id: 1,
          role: "manager",
          is_active: true,
          granted_by: ADMIN_USER_ID,
          created_at: "2026-12-29T01:00:00Z",
          updated_at: "2026-12-29T01:05:00Z",
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          exported_at: "2026-12-29T01:10:00Z",
          profile: { id: TARGET_USER_ID, full_name: "Samira Demo" },
          consents: [],
          membership: null,
          loyalty_account: null,
          sales: [],
          loyalty_ledger: [],
          event_reservations: [],
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          refund_id: 77,
          sale_status: "refunded",
          points_reversed: 4,
          points_restored: 0,
          debt_points_added: 0,
          balance_after: 56,
          carry_after_centimes: 0,
          idempotent_replay: false,
        },
        error: null,
      });

    requireStaffRoleMock.mockResolvedValue(makeMemberContext("admin"));
    createClientMock.mockResolvedValue({ rpc: rpcMock });

    const r1 = await setStaffRoleAction(VALID_STAFF_ROLE_INPUT);
    expect(r1.ok).toBe(true);
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin");
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/settings");
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/audit");

    revalidatePathMock.mockClear();

    const r2 = await exportMemberCndpAction(VALID_CNDP_EXPORT_INPUT);
    expect(r2.ok).toBe(true);
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/audit");

    revalidatePathMock.mockClear();

    const r3 = await processAdminRefundAction({
      saleId: 55,
      refundedCentimes: 4500,
      reason: "Customer cancelled order at counter",
      idempotencyKey: "refund-55-full-01",
      restoreRedeemedPoints: false,
    });
    expect(r3.ok).toBe(true);
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin");
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/audit");
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/members");
  });

  it("does not revalidate paths when Server Actions fail RBAC or validation", async () => {
    requireStaffRoleMock.mockResolvedValue(
      makeMemberContext("manager", { storeId: 1 }),
    );
    createClientMock.mockResolvedValue({ rpc: vi.fn() });

    const r1 = await setStaffRoleAction(VALID_STAFF_ROLE_INPUT);
    expect(r1.ok).toBe(false);
    expect(revalidatePathMock).not.toHaveBeenCalled();

    const r2 = await exportMemberCndpAction({
      userId: "bad-uuid",
      reason: "no",
    });
    expect(r2.ok).toBe(false);
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });
});

describe("mapAdminError (SQL sanitization)", () => {
  it("maps known SQLSTATE codes without leaking raw SQL or schema details", () => {
    const cases: Array<{
      code: string;
      expected: ReturnType<typeof mapAdminError>["code"];
      rawMessage: string;
    }> = [
      {
        code: "42501",
        expected: "unauthorized",
        rawMessage: "permission denied for table public.staff_roles",
      },
      {
        code: "23505",
        expected: "conflict",
        rawMessage:
          'duplicate key value violates unique constraint "staff_roles_user_store_unique"',
      },
      {
        code: "P0001",
        expected: "business_rule",
        rawMessage: "Cannot remove the last active admin in public.staff_roles",
      },
      {
        code: "P0002",
        expected: "not_found",
        rawMessage: "Target profile not found in public.profiles",
      },
      {
        code: "22023",
        expected: "validation",
        rawMessage: "invalid parameter p_role on public.admin_set_staff_role",
      },
    ];

    for (const c of cases) {
      const mapped = mapAdminError({
        code: c.code,
        message: c.rawMessage,
        details: "Key (user_id)=(...) already exists.",
        hint: "Check schema public.staff_roles",
      });
      expect(mapped.code).toBe(c.expected);
      expect(mapped.sqlstate).toBe(c.code);
      expect(mapped.message).not.toContain("public.");
      expect(mapped.message).not.toContain("staff_roles_user_store_unique");
      expect(mapped.message).not.toContain("Key (user_id)");
    }
  });

  it("handles unknown SQLSTATE and non-object errors safely", () => {
    const unknownSql = mapAdminError({
      code: "XX000",
      message: "internal postgres crash on public.audit_events",
    });
    expect(unknownSql.code).toBe("unknown");
    expect(unknownSql.sqlstate).toBe("XX000");
    expect(unknownSql.message).not.toContain("audit_events");

    const plainError = mapAdminError(new Error("raw stack trace secret"));
    expect(plainError.code).toBe("unknown");
    expect(plainError.message).not.toContain("raw stack trace");
  });
});

function createChainQuery(result: { data: unknown; error: unknown }) {
  const builder: Record<string, unknown> = {};
  const chainMethods = ["select", "eq", "gte", "order", "limit", "ilike"];
  for (const method of chainMethods) {
    builder[method] = vi.fn(() => builder);
  }
  builder.then = (
    onFulfilled: (value: { data: unknown; error: unknown }) => unknown,
  ) => Promise.resolve(result).then(onFulfilled);
  return builder;
}

describe("M1 Overview & Members Desk read-only queries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks member and barista on getAdminOverviewRichData, getAdminMembersDeskExtras, and getAdminMemberAuditLedger", async () => {
    for (const role of [null, "barista"] as const) {
      const fromMock = vi.fn();
      const deps = {
        requireStaffRole: vi
          .fn()
          .mockResolvedValue(makeMemberContext(role, { storeId: 1 })),
        createClient: vi.fn().mockResolvedValue({
          from: fromMock,
        } as unknown as AdminSupabaseClient),
      };

      await expect(getAdminOverviewRichData(deps)).rejects.toThrow(
        /Manager or Admin role required/,
      );
      await expect(getAdminMembersDeskExtras(10, deps)).rejects.toThrow(
        /Manager or Admin role required/,
      );

      const ledgerRes = await getAdminMemberAuditLedger(
        { membershipId: 10 },
        deps,
      );
      expect(ledgerRes.ok).toBe(false);
      if (!ledgerRes.ok) {
        expect(ledgerRes.error.code).toBe("unauthorized");
        expect(ledgerRes.error.sqlstate).toBe("42501");
      }

      expect(fromMock).not.toHaveBeenCalled();
    }
  });

  it("computes 7-day dailySeries excluding voided/refunded sales and handles empty tables on getAdminOverviewRichData", async () => {
    const todayIso = new Date().toISOString();
    let salesCallCount = 0;

    const fromMock = vi.fn((table: string) => {
      if (table === "sales") {
        salesCallCount += 1;
        if (salesCallCount === 1) {
          return createChainQuery({
            data: [
              {
                status: "completed",
                net_paid_centimes: 4500,
                points_earned: 4,
                points_redeemed: 0,
                created_at: todayIso,
              },
              {
                status: "voided",
                net_paid_centimes: 9900,
                points_earned: 9,
                points_redeemed: 0,
                created_at: todayIso,
              },
              {
                status: "refunded",
                net_paid_centimes: 3500,
                points_earned: 3,
                points_redeemed: 20,
                created_at: todayIso,
              },
            ],
            error: null,
          });
        }
        return createChainQuery({ data: [], error: null });
      }
      return createChainQuery({ data: [], error: null });
    });

    const deps = {
      requireStaffRole: vi
        .fn()
        .mockResolvedValue(makeMemberContext("manager", { storeId: 1 })),
      createClient: vi.fn().mockResolvedValue({
        from: fromMock,
      } as unknown as AdminSupabaseClient),
    };

    const rich = await getAdminOverviewRichData(deps);

    expect(rich.dailySeries).toHaveLength(7);
    const todayBucket = rich.dailySeries.find((d) => d.isToday);
    expect(todayBucket).toBeDefined();
    expect(todayBucket?.netSalesCentimes).toBe(4500);
    expect(todayBucket?.pointsEarned).toBe(4);
    expect(todayBucket?.pointsRedeemed).toBe(0);
    expect(todayBucket?.salesCount).toBe(1);
    expect(rich.recentSales).toEqual([]);
    expect(rich.upcomingEvents).toEqual([]);
    expect(rich.effectiveRule.status).toBe("draft");
    expect(rich.rewards).toEqual([]);
  });

  it("loads rewards, effectiveRule, and bounded initialLedger via getAdminMembersDeskExtras", async () => {
    const ledgerSelectSpy = vi.fn();
    const fromMock = vi.fn((table: string) => {
      if (table === "loyalty_rule_versions") {
        return createChainQuery({
          data: [
            {
              id: 1,
              version_number: 1,
              status: "draft",
              spend_step_centimes: 1000,
              points_per_step: 1,
              carry_remainder: true,
              max_rewards_per_sale: 1,
              allow_stacking: false,
              points_expiry_months: null,
              notes: null,
              activated_at: null,
              created_at: "2026-12-01T00:00:00Z",
            },
          ],
          error: null,
        });
      }
      if (table === "rewards") {
        return createChainQuery({
          data: [
            {
              id: 1,
              code: "CAFE_10DH",
              title_fr: "10 DH off",
              title_en: "10 DH off",
              description_fr: null,
              description_en: null,
              points_cost: 20,
              discount_centimes: 1000,
              min_eligible_spend_centimes: 3500,
              eligible_scopes: ["drink", "food"],
              is_active: true,
              is_draft: true,
              sort_order: 10,
            },
          ],
          error: null,
        });
      }
      if (table === "loyalty_ledger") {
        const chain = createChainQuery({
          data: [
            {
              id: 88,
              entry_type: "earn",
              points_delta: 4,
              balance_after: 24,
              carry_after_centimes: 500,
              rule_version_id: 1,
              sale_id: 12,
              refund_id: null,
              redemption_hold_id: null,
              reason: "Verified counter purchase",
              created_at: "2026-12-29T10:00:00Z",
            },
          ],
          error: null,
        });
        chain.select = vi.fn((cols: string) => {
          ledgerSelectSpy(cols);
          return chain;
        });
        return chain;
      }
      return createChainQuery({ data: [], error: null });
    });

    const deps = {
      requireStaffRole: vi
        .fn()
        .mockResolvedValue(makeMemberContext("manager", { storeId: 1 })),
      createClient: vi.fn().mockResolvedValue({
        from: fromMock,
      } as unknown as AdminSupabaseClient),
    };

    const extras = await getAdminMembersDeskExtras(10, deps);
    expect(extras.rewards).toHaveLength(1);
    expect(extras.rewards[0]?.code).toBe("CAFE_10DH");
    expect(extras.effectiveRule.spendStepCentimes).toBe(1000);
    expect(extras.initialLedger).toHaveLength(1);
    expect(extras.initialLedger[0]?.id).toBe(88);

    const selectedCols = String(ledgerSelectSpy.mock.calls[0]?.[0] ?? "");
    expect(selectedCols).not.toContain("actor_id");
    expect(selectedCols).not.toContain("idempotency_key");

    const emptyExtras = await getAdminMembersDeskExtras(null, deps);
    expect(emptyExtras.initialLedger).toEqual([]);
  });

  it("enforces Zod validation, minimal projection, limit(50), and sanitized errors on getAdminMemberAuditLedger & Action", async () => {
    const selectSpy = vi.fn();
    const limitSpy = vi.fn();

    requireStaffRoleMock.mockResolvedValue(
      makeMemberContext("manager", { storeId: 1 }),
    );
    createClientMock.mockResolvedValue({
      from: vi.fn(() => {
        const chain = createChainQuery({
          data: [
            {
              id: 101,
              entry_type: "redeem",
              points_delta: -20,
              balance_after: 40,
              carry_after_centimes: 0,
              rule_version_id: 1,
              sale_id: 55,
              refund_id: null,
              redemption_hold_id: 9,
              reason: "Counter reward redeemed",
              created_at: "2026-12-29T10:15:00Z",
            },
          ],
          error: null,
        });
        chain.select = vi.fn((cols: string) => {
          selectSpy(cols);
          return chain;
        });
        chain.limit = vi.fn((n: number) => {
          limitSpy(n);
          return chain;
        });
        return chain;
      }),
    });

    const badRes = await getAdminMemberLedgerAction({ membershipId: -1 });
    expect(badRes.ok).toBe(false);
    if (!badRes.ok) {
      expect(badRes.error.code).toBe("validation");
    }

    const okRes = await getAdminMemberLedgerAction({ membershipId: 10 });
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.data).toHaveLength(1);
      expect(okRes.data[0]?.pointsDelta).toBe(-20);
      expect(JSON.stringify(okRes.data)).not.toContain("actor_id");
      expect(JSON.stringify(okRes.data)).not.toContain("idempotency_key");
    }
    expect(limitSpy).toHaveBeenCalledWith(50);
    const cols = String(selectSpy.mock.calls[0]?.[0] ?? "");
    expect(cols).not.toContain("actor_id");
    expect(cols).not.toContain("idempotency_key");

    const dbErrRes = await getAdminMemberAuditLedger(
      { membershipId: 10 },
      {
        requireStaffRole: vi
          .fn()
          .mockResolvedValue(makeMemberContext("admin")),
        createClient: vi.fn().mockResolvedValue({
          from: vi.fn(() =>
            createChainQuery({
              data: null,
              error: {
                code: "42501",
                message: "permission denied for public.loyalty_ledger",
              },
            }),
          ),
        } as unknown as AdminSupabaseClient),
      },
    );
    expect(dbErrRes.ok).toBe(false);
    if (!dbErrRes.ok) {
      expect(dbErrRes.error.code).toBe("unauthorized");
      expect(dbErrRes.error.message).not.toContain("public.loyalty_ledger");
    }

    const transportErrRes = await getAdminMemberAuditLedger(
      { membershipId: 10 },
      {
        requireStaffRole: vi
          .fn()
          .mockResolvedValue(makeMemberContext("admin")),
        createClient: vi.fn().mockResolvedValue({
          from: vi.fn(() => {
            throw new Error(
              "ECONNREFUSED " + "postgres" + "://secret@db.internal:5432",
            );
          }),
        } as unknown as AdminSupabaseClient),
      },
    );
    expect(transportErrRes.ok).toBe(false);
    if (!transportErrRes.ok) {
      expect(transportErrRes.error.code).toBe("unknown");
      expect(transportErrRes.error.message).not.toContain("ECONNREFUSED");
      expect(transportErrRes.error.message).not.toContain("postgres" + "://");
      expect(transportErrRes.error.message).not.toContain("db.internal");
    }
  });
});

const VALID_UPSERT_EVENT_INPUT: AdminUpsertEventInput = {
  id: null,
  storeId: 1,
  slug: "gauthier-cupping-session",
  titleFr: "Atelier Cupping Gauthier",
  titleEn: "Gauthier Cupping Workshop",
  descriptionFr: "Découverte sensorielle des cafés de spécialité à Gauthier.",
  descriptionEn: "Sensory specialty coffee tasting session in Gauthier.",
  startsAt: "2027-01-15T10:00:00+01:00",
  endsAt: "2027-01-15T12:00:00+01:00",
  capacity: 12,
  priceCentimes: 15000,
  status: "draft",
  reason: "Schedule January cupping workshop",
};

describe("upsertEventForAdmin & upsertAdminEventAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows admin to create an event via admin_upsert_event RPC and revalidates admin & public event paths", async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: {
        id: 41,
        store_id: 1,
        slug: "gauthier-cupping-session",
        title_fr: "Atelier Cupping Gauthier",
        title_en: "Gauthier Cupping Workshop",
        description_fr:
          "Découverte sensorielle des cafés de spécialité à Gauthier.",
        description_en:
          "Sensory specialty coffee tasting session in Gauthier.",
        starts_at: "2027-01-15T10:00:00+01:00",
        ends_at: "2027-01-15T12:00:00+01:00",
        capacity: 12,
        confirmed_count: 0,
        price_centimes: 15000,
        status: "draft",
        image_path: null,
        created_at: "2026-12-29T20:00:00Z",
      },
      error: null,
    });

    const deps = {
      requireStaffRole: vi.fn().mockResolvedValue(makeMemberContext("admin")),
      createClient: vi
        .fn()
        .mockResolvedValue({ rpc: rpcMock } as unknown as AdminSupabaseClient),
    };

    const res = await upsertEventForAdmin(VALID_UPSERT_EVENT_INPUT, deps);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data).toEqual({
        id: 41,
        storeId: 1,
        slug: "gauthier-cupping-session",
        titleFr: "Atelier Cupping Gauthier",
        titleEn: "Gauthier Cupping Workshop",
        descriptionFr:
          "Découverte sensorielle des cafés de spécialité à Gauthier.",
        descriptionEn:
          "Sensory specialty coffee tasting session in Gauthier.",
        startsAt: "2027-01-15T10:00:00+01:00",
        endsAt: "2027-01-15T12:00:00+01:00",
        capacity: 12,
        confirmedCount: 0,
        priceCentimes: 15000,
        status: "draft",
        imagePath: null,
        createdAt: "2026-12-29T20:00:00Z",
      });
    }

    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(rpcMock).toHaveBeenCalledWith("admin_upsert_event", {
      p_id: null,
      p_store_id: 1,
      p_slug: "gauthier-cupping-session",
      p_title_fr: "Atelier Cupping Gauthier",
      p_title_en: "Gauthier Cupping Workshop",
      p_description_fr:
        "Découverte sensorielle des cafés de spécialité à Gauthier.",
      p_description_en:
        "Sensory specialty coffee tasting session in Gauthier.",
      p_starts_at: "2027-01-15T10:00:00+01:00",
      p_ends_at: "2027-01-15T12:00:00+01:00",
      p_capacity: 12,
      p_price_centimes: 15000,
      p_status: "draft",
      p_reason: "Schedule January cupping workshop",
      p_image_path: null,
    });

    requireStaffRoleMock.mockResolvedValue(makeMemberContext("admin"));
    createClientMock.mockResolvedValue({ rpc: rpcMock });

    const actionRes = await upsertAdminEventAction(VALID_UPSERT_EVENT_INPUT);
    expect(actionRes.ok).toBe(true);
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin");
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/events");
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/audit");
    expect(revalidatePathMock).toHaveBeenCalledWith("/events");
    expect(revalidatePathMock).toHaveBeenCalledWith(
      "/events/gauthier-cupping-session",
    );
  });

  it("blocks non-admin roles (member, barista, manager) with unauthorized and zero RPC calls", async () => {
    for (const role of [null, "barista", "manager"] as const) {
      const rpcMock = vi.fn();
      const deps = {
        requireStaffRole: vi
          .fn()
          .mockResolvedValue(makeMemberContext(role, { storeId: 1 })),
        createClient: vi
          .fn()
          .mockResolvedValue({ rpc: rpcMock } as unknown as AdminSupabaseClient),
      };

      const res = await upsertEventForAdmin(VALID_UPSERT_EVENT_INPUT, deps);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error.code).toBe("unauthorized");
        expect(res.error.sqlstate).toBe("42501");
      }
      expect(rpcMock).not.toHaveBeenCalled();
    }

    requireStaffRoleMock.mockResolvedValue(
      makeMemberContext("manager", { storeId: 1 }),
    );
    createClientMock.mockResolvedValue({ rpc: vi.fn() });
    const actionRes = await upsertAdminEventAction(VALID_UPSERT_EVENT_INPUT);
    expect(actionRes.ok).toBe(false);
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("rejects invalid event inputs (endsAt <= startsAt, invalid slug) before calling RPC", async () => {
    expect(
      adminUpsertEventInputSchema.safeParse({
        ...VALID_UPSERT_EVENT_INPUT,
        endsAt: VALID_UPSERT_EVENT_INPUT.startsAt,
      }).success,
    ).toBe(false);

    expect(
      adminUpsertEventInputSchema.safeParse({
        ...VALID_UPSERT_EVENT_INPUT,
        slug: "Invalid Slug With Spaces!",
      }).success,
    ).toBe(false);

    const rpcMock = vi.fn();
    const deps = {
      requireStaffRole: vi.fn().mockResolvedValue(makeMemberContext("admin")),
      createClient: vi
        .fn()
        .mockResolvedValue({ rpc: rpcMock } as unknown as AdminSupabaseClient),
    };

    const badTimeRes = await upsertEventForAdmin(
      {
        ...VALID_UPSERT_EVENT_INPUT,
        endsAt: "2027-01-15T09:00:00+01:00",
      },
      deps,
    );
    expect(badTimeRes.ok).toBe(false);
    if (!badTimeRes.ok) {
      expect(badTimeRes.error.code).toBe("validation");
      expect(badTimeRes.error.sqlstate).toBe("22023");
    }

    const badSlugRes = await upsertEventForAdmin(
      {
        ...VALID_UPSERT_EVENT_INPUT,
        slug: "bad_slug!",
      },
      deps,
    );
    expect(badSlugRes.ok).toBe(false);
    if (!badSlugRes.ok) {
      expect(badSlugRes.error.code).toBe("validation");
      expect(badSlugRes.error.sqlstate).toBe("22023");
    }

    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("maps P0001 (capacity lower than confirmed reservations) to sanitized business_rule error", async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: null,
      error: {
        code: "P0001",
        message:
          "Capacity cannot be lower than confirmed reservations (8 confirmed) on public.events",
      },
    });

    const deps = {
      requireStaffRole: vi.fn().mockResolvedValue(makeMemberContext("admin")),
      createClient: vi
        .fn()
        .mockResolvedValue({ rpc: rpcMock } as unknown as AdminSupabaseClient),
    };

    const res = await upsertEventForAdmin(
      {
        ...VALID_UPSERT_EVENT_INPUT,
        id: 41,
        capacity: 5,
      },
      deps,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("business_rule");
      expect(res.error.sqlstate).toBe("P0001");
      expect(res.error.message).not.toContain("public.events");
    }
  });

  it("maps 23505 (duplicate event slug) to sanitized conflict error", async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: null,
      error: {
        code: "23505",
        message:
          'duplicate key value violates unique constraint "events_slug_key"',
      },
    });

    const deps = {
      requireStaffRole: vi.fn().mockResolvedValue(makeMemberContext("admin")),
      createClient: vi
        .fn()
        .mockResolvedValue({ rpc: rpcMock } as unknown as AdminSupabaseClient),
    };

    const res = await upsertEventForAdmin(VALID_UPSERT_EVENT_INPUT, deps);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("conflict");
      expect(res.error.sqlstate).toBe("23505");
      expect(res.error.message).not.toContain("events_slug_key");
    }
  });

  it("accepts valid relative and HTTPS imagePath values and rejects dangerous image URLs before RPC", async () => {
    expect(eventImagePathSchema.parse("/uploads/events/atelier.jpg")).toBe(
      "/uploads/events/atelier.jpg",
    );
    expect(eventImagePathSchema.parse("https://cdn.example.com/a.webp")).toBe(
      "https://cdn.example.com/a.webp",
    );
    expect(eventImagePathSchema.parse("   ")).toBeNull();
    expect(eventImagePathSchema.parse(null)).toBeNull();

    const dangerousUrls = [
      "javascript:alert(1)",
      "../secret.png",
      "/uploads/../secret.png",
      "//evil.example/a.jpg",
      "http://insecure.example/a.jpg",
    ];

    const rpcMock = vi.fn();
    const deps = {
      requireStaffRole: vi.fn().mockResolvedValue(makeMemberContext("admin")),
      createClient: vi
        .fn()
        .mockResolvedValue({ rpc: rpcMock } as unknown as AdminSupabaseClient),
    };

    for (const badPath of dangerousUrls) {
      expect(eventImagePathSchema.safeParse(badPath).success).toBe(false);
      const res = await upsertEventForAdmin(
        {
          ...VALID_UPSERT_EVENT_INPUT,
          imagePath: badPath,
        },
        deps,
      );
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error.code).toBe("validation");
        expect(res.error.sqlstate).toBe("22023");
      }
    }
    expect(rpcMock).not.toHaveBeenCalled();

    for (const validPath of [
      "/uploads/events/atelier.jpg",
      "https://cdn.example.com/a.webp",
    ]) {
      rpcMock.mockResolvedValueOnce({
        data: {
          id: 42,
          store_id: 1,
          slug: "gauthier-cupping-session",
          title_fr: "Atelier Cupping Gauthier",
          title_en: "Gauthier Cupping Workshop",
          description_fr:
            "Découverte sensorielle des cafés de spécialité à Gauthier.",
          description_en:
            "Sensory specialty coffee tasting session in Gauthier.",
          starts_at: "2027-01-15T10:00:00+01:00",
          ends_at: "2027-01-15T12:00:00+01:00",
          capacity: 12,
          confirmed_count: 0,
          price_centimes: 15000,
          status: "draft",
          image_path: validPath,
          created_at: "2026-12-30T00:00:00Z",
        },
        error: null,
      });

      const okRes = await upsertEventForAdmin(
        {
          ...VALID_UPSERT_EVENT_INPUT,
          imagePath: validPath,
        },
        deps,
      );
      expect(okRes.ok).toBe(true);
      if (okRes.ok) {
        expect(okRes.data.imagePath).toBe(validPath);
      }
      expect(rpcMock).toHaveBeenLastCalledWith(
        "admin_upsert_event",
        expect.objectContaining({ p_image_path: validPath }),
      );
    }
  });
});

describe("uploadAdminEventImageAction security checks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks non-admin callers before inspecting FormData", async () => {
    requireStaffRoleMock.mockResolvedValue(
      makeMemberContext("manager", { storeId: 1 }),
    );
    const formData = new FormData();
    const res = await uploadAdminEventImageAction(formData);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("unauthorized");
      expect(res.error.sqlstate).toBe("42501");
    }
  });

  it("rejects spoofed image signatures and unsupported MIME types", async () => {
    requireStaffRoleMock.mockResolvedValue(makeMemberContext("admin"));

    const spoofedPng = new File(
      [new Uint8Array([0x3c, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0x3e])],
      "evil.png",
      { type: "image/png" },
    );
    const formData1 = new FormData();
    formData1.set("file", spoofedPng);
    const res1 = await uploadAdminEventImageAction(formData1);
    expect(res1.ok).toBe(false);
    if (!res1.ok) {
      expect(res1.error.code).toBe("validation");
      expect(res1.error.sqlstate).toBe("22023");
    }
    expect(createClientMock).not.toHaveBeenCalled();

    const validPngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
    ]);
    const uploadMock = vi.fn().mockResolvedValue({ data: { path: "x.png" }, error: null });
    const getPublicUrlMock = vi.fn((name: string) => ({
      data: {
        publicUrl: `https://example.supabase.co/storage/v1/object/public/event-images/${name}`,
      },
    }));
    const storageFromMock = vi.fn(() => ({
      upload: uploadMock,
      getPublicUrl: getPublicUrlMock,
    }));
    createClientMock.mockResolvedValueOnce({
      storage: { from: storageFromMock },
    });

    const okFile = new File([validPngBytes], "workshop.png", {
      type: "image/png",
    });
    const okForm = new FormData();
    okForm.set("file", okFile);
    const okRes = await uploadAdminEventImageAction(okForm);
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.data.imagePath).toMatch(
        /^https:\/\/example\.supabase\.co\/storage\/v1\/object\/public\/event-images\/[0-9a-f-]+\.png$/,
      );
    }
    expect(storageFromMock).toHaveBeenCalledWith("event-images");
    expect(uploadMock).toHaveBeenCalledTimes(1);

    const svgFile = new File(["<svg></svg>"], "evil.svg", {
      type: "image/svg+xml",
    });
    const formData2 = new FormData();
    formData2.set("file", svgFile);
    const res2 = await uploadAdminEventImageAction(formData2);
    expect(res2.ok).toBe(false);
    if (!res2.ok) {
      expect(res2.error.code).toBe("validation");
      expect(res2.error.sqlstate).toBe("22023");
    }
  });
});

describe("getAdminGovernanceSnapshot directoryUsers", () => {
  it("builds sorted directoryUsers with masked phone, memberCode, and activeRoles", async () => {
    const fromMock = vi.fn((table: string) => {
      if (table === "staff_roles") {
        return createChainQuery({
          data: [
            {
              id: 1,
              user_id: ADMIN_USER_ID,
              store_id: null,
              role: "admin",
              is_active: true,
              granted_by: null,
              created_at: "2026-12-01T00:00:00Z",
              updated_at: "2026-12-01T00:00:00Z",
            },
            {
              id: 2,
              user_id: TARGET_USER_ID,
              store_id: 1,
              role: "barista",
              is_active: false,
              granted_by: ADMIN_USER_ID,
              created_at: "2026-12-02T00:00:00Z",
              updated_at: "2026-12-02T00:00:00Z",
            },
          ],
          error: null,
        });
      }
      if (table === "profiles") {
        return createChainQuery({
          data: [
            {
              id: TARGET_USER_ID,
              full_name: "Yasmine Demo",
              phone: "+212611223344",
            },
            {
              id: ADMIN_USER_ID,
              full_name: "Alex Morgan",
              phone: "+212612345678",
            },
          ],
          error: null,
        });
      }
      if (table === "memberships") {
        return createChainQuery({
          data: [
            { user_id: ADMIN_USER_ID, member_code: "FROG-ADMIN1" },
            { user_id: TARGET_USER_ID, member_code: "FROG-DEMO42" },
          ],
          error: null,
        });
      }
      return createChainQuery({ data: [], error: null });
    });

    const snapshot = await getAdminGovernanceSnapshot({
      requireStaffRole: vi.fn().mockResolvedValue(makeMemberContext("admin")),
      createClient: vi.fn().mockResolvedValue({
        from: fromMock,
      } as unknown as AdminSupabaseClient),
    });

    expect(snapshot.directoryUsers).toEqual([
      {
        userId: ADMIN_USER_ID,
        fullName: "Alex Morgan",
        memberCode: "FROG-ADMIN1",
        maskedPhone: "***5678",
        activeRoles: ["admin"],
      },
      {
        userId: TARGET_USER_ID,
        fullName: "Yasmine Demo",
        memberCode: "FROG-DEMO42",
        maskedPhone: "***3344",
        activeRoles: [],
      },
    ]);
  });
});

const VALID_CREATE_STAFF_USER_INPUT: AdminCreateStaffUserInput = {
  fullName: "Karim Barista",
  email: "Karim.Barista@demo.frog",
  phone: "06 12 34 56 78",
  temporaryPassword: "TempPassword123!",
  role: "barista",
  storeId: 1,
  reason: "Onboard Gauthier morning barista",
};

describe("createStaffUserForAdmin & createStaffUserAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates email, password length, Moroccan phone, and reason on adminCreateStaffUserInputSchema", () => {
    expect(
      adminCreateStaffUserInputSchema.safeParse(VALID_CREATE_STAFF_USER_INPUT)
        .success,
    ).toBe(true);

    expect(
      adminCreateStaffUserInputSchema.safeParse({
        ...VALID_CREATE_STAFF_USER_INPUT,
        email: "not-an-email",
      }).success,
    ).toBe(false);

    expect(
      adminCreateStaffUserInputSchema.safeParse({
        ...VALID_CREATE_STAFF_USER_INPUT,
        temporaryPassword: "short",
      }).success,
    ).toBe(false);

    expect(
      adminCreateStaffUserInputSchema.safeParse({
        ...VALID_CREATE_STAFF_USER_INPUT,
        phone: "01 23 45 67 89",
      }).success,
    ).toBe(false);

    expect(
      adminCreateStaffUserInputSchema.safeParse({
        ...VALID_CREATE_STAFF_USER_INPUT,
        reason: "ok",
      }).success,
    ).toBe(false);
  });

  it("creates staff user via signUpUser and assigns role via admin_set_staff_role", async () => {
    const signUpUserMock = vi.fn().mockResolvedValue({
      userId: TARGET_USER_ID,
      alreadyExists: false,
      emailConfirmationPending: true,
      errorMessage: null,
    });
    const rpcMock = vi.fn().mockResolvedValue({
      data: { id: 15 },
      error: null,
    });

    const res = await createStaffUserForAdmin(VALID_CREATE_STAFF_USER_INPUT, {
      requireStaffRole: vi.fn().mockResolvedValue(makeMemberContext("admin")),
      createClient: vi
        .fn()
        .mockResolvedValue({ rpc: rpcMock } as unknown as AdminSupabaseClient),
      signUpUser: signUpUserMock,
    });

    expect(res).toEqual({
      ok: true,
      data: {
        userId: TARGET_USER_ID,
        fullName: "Karim Barista",
        role: "barista",
        storeId: 1,
        emailConfirmationPending: true,
      },
    });

    expect(signUpUserMock).toHaveBeenCalledWith({
      email: "karim.barista@demo.frog",
      password: "TempPassword123!",
      fullName: "Karim Barista",
      phone: "+212612345678",
    });

    expect(rpcMock).toHaveBeenCalledWith("admin_set_staff_role", {
      p_user_id: TARGET_USER_ID,
      p_store_id: 1,
      p_role: "barista",
      p_is_active: true,
      p_reason: "Onboard Gauthier morning barista",
    });
  });

  it("blocks non-admin callers (member, barista, manager) with 42501 and zero signUp or RPC calls", async () => {
    for (const role of [null, "barista", "manager"] as const) {
      const signUpUserMock = vi.fn();
      const rpcMock = vi.fn();

      const res = await createStaffUserForAdmin(VALID_CREATE_STAFF_USER_INPUT, {
        requireStaffRole: vi
          .fn()
          .mockResolvedValue(makeMemberContext(role, { storeId: 1 })),
        createClient: vi
          .fn()
          .mockResolvedValue({ rpc: rpcMock } as unknown as AdminSupabaseClient),
        signUpUser: signUpUserMock,
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error.code).toBe("unauthorized");
        expect(res.error.sqlstate).toBe("42501");
      }
      expect(signUpUserMock).not.toHaveBeenCalled();
      expect(rpcMock).not.toHaveBeenCalled();
    }

    requireStaffRoleMock.mockResolvedValue(
      makeMemberContext("manager", { storeId: 1 }),
    );
    const actionRes = await createStaffUserAction(VALID_CREATE_STAFF_USER_INPUT);
    expect(actionRes.ok).toBe(false);
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("returns conflict and skips admin_set_staff_role when email already exists", async () => {
    const signUpUserMock = vi.fn().mockResolvedValue({
      userId: TARGET_USER_ID,
      alreadyExists: true,
      emailConfirmationPending: false,
      errorMessage: null,
    });
    const rpcMock = vi.fn();

    const res = await createStaffUserForAdmin(VALID_CREATE_STAFF_USER_INPUT, {
      requireStaffRole: vi.fn().mockResolvedValue(makeMemberContext("admin")),
      createClient: vi
        .fn()
        .mockResolvedValue({ rpc: rpcMock } as unknown as AdminSupabaseClient),
      signUpUser: signUpUserMock,
    });

    expect(res).toEqual({
      ok: false,
      error: {
        code: "conflict",
        message: "An account with this email already exists",
      },
    });
    expect(rpcMock).not.toHaveBeenCalled();
  });
});
