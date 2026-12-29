import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MemberContext, StaffRoleName } from "@/lib/auth/session";
import type { Tables } from "@/lib/supabase/database.types";
import {
  adminExportCndpInputSchema,
  adminSetStaffRoleInputSchema,
  type AdminExportCndpInput,
  type AdminSetStaffRoleInput,
} from "@/lib/admin/schemas";
import {
  computeAdminOverviewKpis,
  exportMemberCndpDataForAdmin,
  getAdminAuditSnapshot,
  getAdminEventsSnapshot,
  getAdminGovernanceSnapshot,
  getAdminMembersSnapshot,
  getAdminOverviewSnapshot,
  mapAdminError,
  setStaffRoleForAdmin,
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
  exportMemberCndpAction,
  processAdminRefundAction,
  setStaffRoleAction,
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
