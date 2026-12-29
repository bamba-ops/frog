import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MemberContext, StaffRoleName } from "@/lib/auth/session";
import type { Tables } from "@/lib/supabase/database.types";

const {
  toDataURLMock,
  revalidatePathMock,
  requireMemberMock,
  requireStaffRoleMock,
  createClientMock,
  rpcMock,
} = vi.hoisted(() => {
  const rpc = vi.fn();
  return {
    toDataURLMock: vi.fn<
      (token: string, options?: unknown) => Promise<string>
    >(async () => "data:image/png;base64,MOCK_QR_DATA"),
    revalidatePathMock: vi.fn(),
    requireMemberMock: vi.fn<() => Promise<MemberContext>>(),
    requireStaffRoleMock: vi.fn<
      (
        allowedRoles: readonly StaffRoleName[],
        storeId?: number,
      ) => Promise<MemberContext>
    >(),
    rpcMock: rpc,
    createClientMock: vi.fn(async () => ({
      rpc,
      from: vi.fn(),
    })),
  };
});

vi.mock("qrcode", () => ({
  default: {
    toDataURL: toDataURLMock,
  },
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@/lib/auth/session", () => ({
  requireMember: requireMemberMock,
  requireStaffRole: requireStaffRoleMock,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: createClientMock,
}));

import {
  releaseRewardHoldAction,
  reserveRewardHoldAction,
} from "@/app/actions/loyalty";
import {
  processSaleRefundInputSchema,
  recordVerifiedSaleInputSchema,
  releaseRewardHoldInputSchema,
  reserveRewardHoldInputSchema,
} from "@/lib/loyalty/schemas";
import {
  mapLoyaltyError,
  processSaleRefundForManager,
  recordVerifiedSaleForStaff,
  releaseRewardHoldForMember,
  reserveRewardHoldForMember,
  type LoyaltySupabaseClient,
} from "@/lib/loyalty/server";

function buildMemberContext(
  overrides?: Partial<{
    userId: string;
    email: string;
    membershipStatus: string;
    staffRoles: Tables<"staff_roles">[];
  }>,
): MemberContext {
  const userId = overrides?.userId ?? "11111111-1111-4111-8111-111111111111";
  const now = "2026-12-29T00:00:00.000Z";

  return {
    userId,
    email: overrides?.email ?? "member.a@demo.frog",
    profile: {
      id: userId,
      full_name: "Alex Demo",
      phone: "+212600000001",
      preferred_locale: "fr",
      birthday_day: null,
      birthday_month: null,
      created_at: now,
      updated_at: now,
    },
    membership: {
      id: 101,
      user_id: userId,
      member_code: "FROG-DEMO01",
      status: overrides?.membershipStatus ?? "active",
      tier_label: "member",
      joined_at: now,
      updated_at: now,
    },
    loyaltyAccount: {
      id: 201,
      membership_id: 101,
      points_available: 80,
      points_held: 0,
      lifetime_points_earned: 120,
      spend_carry_centimes: 500,
      negative_debt_points: 0,
      updated_at: now,
    },
    staffRoles: overrides?.staffRoles ?? [],
  };
}

function buildStaffRoleRow(
  role: StaffRoleName,
  storeId: number | null = 1,
): Tables<"staff_roles"> {
  const now = "2026-12-29T00:00:00.000Z";
  return {
    id: 1,
    user_id: "33333333-3333-4333-8333-333333333333",
    store_id: storeId,
    role,
    is_active: true,
    granted_by: null,
    created_at: now,
    updated_at: now,
  };
}

describe("FROG Loyalty Server Layer & Actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Zod input validation", () => {
    it("rejects invalid reserveRewardHoldInputSchema and releaseRewardHoldInputSchema payloads", () => {
      expect(
        reserveRewardHoldInputSchema.safeParse({
          rewardId: 0,
          idempotencyKey: "hold-key-1",
        }).success,
      ).toBe(false);

      expect(
        reserveRewardHoldInputSchema.safeParse({
          rewardId: 1,
          idempotencyKey: "abc",
        }).success,
      ).toBe(false);

      expect(
        reserveRewardHoldInputSchema.safeParse({
          rewardId: 1,
          idempotencyKey: "x".repeat(121),
        }).success,
      ).toBe(false);

      expect(
        releaseRewardHoldInputSchema.safeParse({ holdId: -5 }).success,
      ).toBe(false);
      expect(
        releaseRewardHoldInputSchema.safeParse({ holdId: 1.5 }).success,
      ).toBe(false);
    });

    it("rejects invalid recordVerifiedSaleInputSchema payloads", () => {
      const validBase = {
        storeId: 1,
        membershipId: 101,
        externalReceiptId: "SAPHIR-1001",
        eligibleCafeCentimes: 4500,
        eligibleMerchCentimes: 0,
        nonEligibleCentimes: 0,
        redemptionHoldId: null,
        source: "staff_manual" as const,
        idempotencyKey: "idem-sale-1001",
      };

      expect(recordVerifiedSaleInputSchema.safeParse(validBase).success).toBe(
        true,
      );

      expect(
        recordVerifiedSaleInputSchema.safeParse({
          ...validBase,
          storeId: 0,
        }).success,
      ).toBe(false);

      expect(
        recordVerifiedSaleInputSchema.safeParse({
          ...validBase,
          membershipId: -1,
        }).success,
      ).toBe(false);

      expect(
        recordVerifiedSaleInputSchema.safeParse({
          ...validBase,
          externalReceiptId: "   ",
        }).success,
      ).toBe(false);

      expect(
        recordVerifiedSaleInputSchema.safeParse({
          ...validBase,
          eligibleCafeCentimes: -100,
        }).success,
      ).toBe(false);

      expect(
        recordVerifiedSaleInputSchema.safeParse({
          ...validBase,
          eligibleCafeCentimes: 0,
          eligibleMerchCentimes: 0,
          nonEligibleCentimes: 0,
        }).success,
      ).toBe(false);

      expect(
        recordVerifiedSaleInputSchema.safeParse({
          ...validBase,
          source: "unknown_pos",
        }).success,
      ).toBe(false);

      expect(
        recordVerifiedSaleInputSchema.safeParse({
          ...validBase,
          idempotencyKey: "123",
        }).success,
      ).toBe(false);
    });

    it("rejects invalid processSaleRefundInputSchema payloads", () => {
      const validBase = {
        saleId: 55,
        refundedCentimes: 2000,
        reason: "Customer cancelled drink",
        idempotencyKey: "idem-refund-55",
        restoreRedeemedPoints: false,
        externalRefundRef: "SAPHIR-REF-55",
      };

      expect(processSaleRefundInputSchema.safeParse(validBase).success).toBe(
        true,
      );

      expect(
        processSaleRefundInputSchema.safeParse({
          ...validBase,
          saleId: 0,
        }).success,
      ).toBe(false);

      expect(
        processSaleRefundInputSchema.safeParse({
          ...validBase,
          refundedCentimes: 0,
        }).success,
      ).toBe(false);

      expect(
        processSaleRefundInputSchema.safeParse({
          ...validBase,
          reason: "ab",
        }).success,
      ).toBe(false);

      expect(
        processSaleRefundInputSchema.safeParse({
          ...validBase,
          idempotencyKey: "bad",
        }).success,
      ).toBe(false);

      expect(
        processSaleRefundInputSchema.safeParse({
          ...validBase,
          externalRefundRef: "   ",
        }).success,
      ).toBe(false);
    });
  });

  describe("SQLSTATE error mapping", () => {
    it("maps known SQLSTATE codes cleanly without exposing raw DB details", () => {
      expect(
        mapLoyaltyError({
          code: "42501",
          message: "secret schema.table constraint leaked",
        }),
      ).toEqual({
        code: "unauthorized",
        message: "You are not authorized to perform this loyalty operation.",
        sqlstate: "42501",
      });

      expect(mapLoyaltyError({ code: "23505" }).code).toBe("conflict");
      expect(mapLoyaltyError({ code: "P0001" }).code).toBe("business_rule");
      expect(mapLoyaltyError({ code: "P0002" }).code).toBe("not_found");
      expect(mapLoyaltyError({ code: "22023" }).code).toBe("validation");
      expect(mapLoyaltyError(new Error("raw internal error"))).toEqual({
        code: "unknown",
        message: "An unexpected loyalty error occurred.",
      });
    });
  });

  describe("Server authorization boundaries", () => {
    it("requires an authenticated active member for reserveRewardHoldForMember", async () => {
      requireMemberMock.mockRejectedValueOnce(new Error("NEXT_REDIRECT;/login"));

      await expect(
        reserveRewardHoldForMember({
          rewardId: 1,
          idempotencyKey: "idem-unauth-hold",
        }),
      ).rejects.toThrow("NEXT_REDIRECT");
      expect(rpcMock).not.toHaveBeenCalled();

      requireMemberMock.mockResolvedValueOnce(
        buildMemberContext({ membershipStatus: "suspended" }),
      );
      const suspendedResult = await reserveRewardHoldForMember({
        rewardId: 1,
        idempotencyKey: "idem-suspended-hold",
      });
      expect(suspendedResult).toEqual({
        ok: false,
        error: {
          code: "unauthorized",
          message: "Active membership required to reserve a reward.",
          sqlstate: "42501",
        },
      });
      expect(rpcMock).not.toHaveBeenCalled();
    });

    it("blocks a member without staff role from calling recordVerifiedSaleForStaff", async () => {
      requireStaffRoleMock.mockRejectedValueOnce(
        new Error("NEXT_REDIRECT;/club"),
      );

      await expect(
        recordVerifiedSaleForStaff({
          storeId: 1,
          membershipId: 101,
          externalReceiptId: "SAPHIR-UNAUTH-1",
          eligibleCafeCentimes: 4500,
          idempotencyKey: "idem-sale-unauth",
        }),
      ).rejects.toThrow("NEXT_REDIRECT");
      expect(rpcMock).not.toHaveBeenCalled();

      // Defense-in-depth: even if context returns without staff roles, RPC is never called
      requireStaffRoleMock.mockResolvedValueOnce(
        buildMemberContext({ staffRoles: [] }),
      );
      const denied = await recordVerifiedSaleForStaff({
        storeId: 1,
        membershipId: 101,
        externalReceiptId: "SAPHIR-UNAUTH-2",
        eligibleCafeCentimes: 4500,
        idempotencyKey: "idem-sale-unauth-2",
      });
      expect(denied.ok).toBe(false);
      if (!denied.ok) {
        expect(denied.error.code).toBe("unauthorized");
      }
      expect(rpcMock).not.toHaveBeenCalled();
    });

    it("blocks a barista role from calling processSaleRefundForManager", async () => {
      requireStaffRoleMock.mockRejectedValueOnce(
        new Error("NEXT_REDIRECT;/club"),
      );

      await expect(
        processSaleRefundForManager({
          saleId: 12,
          refundedCentimes: 1000,
          reason: "Barista unauthorized attempt",
          idempotencyKey: "idem-refund-barista",
        }),
      ).rejects.toThrow("NEXT_REDIRECT");
      expect(rpcMock).not.toHaveBeenCalled();

      // Defense-in-depth: barista role inside MemberContext is still rejected locally
      requireStaffRoleMock.mockResolvedValueOnce(
        buildMemberContext({ staffRoles: [buildStaffRoleRow("barista", 1)] }),
      );
      const denied = await processSaleRefundForManager({
        saleId: 12,
        refundedCentimes: 1000,
        reason: "Barista unauthorized attempt",
        idempotencyKey: "idem-refund-barista-2",
      });
      expect(denied.ok).toBe(false);
      if (!denied.ok) {
        expect(denied.error.code).toBe("unauthorized");
      }
      expect(rpcMock).not.toHaveBeenCalled();
    });

    it("blocks a suspended member from calling releaseRewardHoldForMember", async () => {
      requireMemberMock.mockResolvedValueOnce(
        buildMemberContext({ membershipStatus: "suspended" }),
      );

      const denied = await releaseRewardHoldForMember({ holdId: 77 });
      expect(denied).toEqual({
        ok: false,
        error: {
          code: "unauthorized",
          message: "Active membership required to release a hold.",
          sqlstate: "42501",
        },
      });
      expect(rpcMock).not.toHaveBeenCalled();
    });

    it("blocks a barista assigned to store 1 from recording a sale for store 2", async () => {
      requireStaffRoleMock.mockResolvedValueOnce(
        buildMemberContext({ staffRoles: [buildStaffRoleRow("barista", 1)] }),
      );

      const denied = await recordVerifiedSaleForStaff({
        storeId: 2,
        membershipId: 101,
        externalReceiptId: "SAPHIR-WRONG-STORE",
        eligibleCafeCentimes: 4500,
        idempotencyKey: "idem-wrong-store",
      });

      expect(denied).toEqual({
        ok: false,
        error: {
          code: "unauthorized",
          message:
            "Staff role for the target store is required to record a sale.",
          sqlstate: "42501",
        },
      });
      expect(rpcMock).not.toHaveBeenCalled();
    });
  });

  describe("Idempotency, concurrency & zero-PII QR generation", () => {
    it("handles concurrent reserveRewardHoldForMember calls: 1 succeeds with opaque frog_r_ QR and 1 maps 23505 conflict", async () => {
      const ctx = buildMemberContext();
      requireMemberMock.mockResolvedValue(ctx);

      const opaqueToken = "frog_r_0123456789abcdef0123456789abcdef0123456789abcdef";
      let callCount = 0;

      rpcMock.mockImplementation(async (fnName: string) => {
        expect(fnName).toBe("reserve_reward_hold");
        callCount += 1;
        if (callCount === 1) {
          return {
            data: {
              hold_id: 77,
              token: opaqueToken,
              status: "reserved",
              expires_at: "2026-12-29T00:10:00.000Z",
              points_reserved: 20,
              discount_centimes: 1000,
              min_spend_centimes: 3500,
              eligible_scopes: ["drink", "food"],
              idempotent_replay: false,
            },
            error: null,
          };
        }
        return {
          data: null,
          error: {
            code: "23505",
            message: "Member already has an active reward reservation",
          },
        };
      });

      const [first, second] = await Promise.all([
        reserveRewardHoldForMember({
          rewardId: 1,
          idempotencyKey: "idem-concurrent-1",
        }),
        reserveRewardHoldForMember({
          rewardId: 2,
          idempotencyKey: "idem-concurrent-2",
        }),
      ]);

      expect(first.ok).toBe(true);
      if (first.ok) {
        expect(first.data.holdId).toBe(77);
        expect(first.data.idempotentReplay).toBe(false);
        expect(first.data.qrDataUrl).toBe("data:image/png;base64,MOCK_QR_DATA");
      }

      expect(second).toEqual({
        ok: false,
        error: {
          code: "conflict",
          message:
            "This request conflicts with an existing record, receipt, or active hold.",
          sqlstate: "23505",
        },
      });

      // QRCode.toDataURL receives ONLY the opaque frog_r_ token (zero PII)
      expect(toDataURLMock).toHaveBeenCalledTimes(1);
      expect(toDataURLMock.mock.calls[0]?.[0]).toBe(opaqueToken);
      expect(toDataURLMock.mock.calls[0]?.[0]).not.toContain(ctx.email);
      expect(toDataURLMock.mock.calls[0]?.[0]).not.toContain(
        ctx.profile.full_name,
      );
      expect(toDataURLMock.mock.calls[0]?.[0]).not.toContain(
        ctx.membership.member_code,
      );
      expect(toDataURLMock.mock.calls[0]?.[0]).not.toContain(ctx.userId);
    });

    it("does not regenerate QR on idempotent replay or non-frog_r_ tokens", async () => {
      requireMemberMock.mockResolvedValue(buildMemberContext());

      rpcMock.mockResolvedValueOnce({
        data: {
          hold_id: 77,
          status: "reserved",
          expires_at: "2026-12-29T00:10:00.000Z",
          points_reserved: 20,
          discount_centimes: 1000,
          min_spend_centimes: 3500,
          eligible_scopes: ["drink", "food"],
          idempotent_replay: true,
        },
        error: null,
      });

      const replay = await reserveRewardHoldForMember({
        rewardId: 1,
        idempotencyKey: "idem-replay-1",
      });

      expect(replay.ok).toBe(true);
      if (replay.ok) {
        expect(replay.data.idempotentReplay).toBe(true);
        expect(replay.data.qrDataUrl).toBeNull();
      }
      expect(toDataURLMock).not.toHaveBeenCalled();

      // Defensive guard: unexpected non-frog_r_ token must never be encoded into QR
      rpcMock.mockResolvedValueOnce({
        data: {
          hold_id: 78,
          token: "invalid_pii_member@demo.frog",
          status: "reserved",
          expires_at: "2026-12-29T00:10:00.000Z",
          points_reserved: 20,
          discount_centimes: 1000,
          min_spend_centimes: 3500,
          eligible_scopes: ["drink", "food"],
          idempotent_replay: false,
        },
        error: null,
      });

      const invalidTokenResp = await reserveRewardHoldForMember({
        rewardId: 1,
        idempotencyKey: "idem-non-frog-token",
      });
      expect(invalidTokenResp.ok).toBe(true);
      if (invalidTokenResp.ok) {
        expect(invalidTokenResp.data.qrDataUrl).toBeNull();
      }
      expect(toDataURLMock).not.toHaveBeenCalled();
    });

    it("supports idempotent replay on recordVerifiedSaleForStaff and processSaleRefundForManager", async () => {
      requireStaffRoleMock.mockResolvedValue(
        buildMemberContext({
          staffRoles: [buildStaffRoleRow("manager", 1)],
        }),
      );

      rpcMock.mockResolvedValueOnce({
        data: {
          sale_id: 301,
          points_earned: 4,
          points_redeemed: 0,
          discount_centimes: 0,
          net_paid_centimes: 4500,
          balance_after: 84,
          carry_after_centimes: 500,
          idempotent_replay: true,
        },
        error: null,
      });

      const saleReplay = await recordVerifiedSaleForStaff({
        storeId: 1,
        membershipId: 101,
        externalReceiptId: "SAPHIR-301",
        eligibleCafeCentimes: 4500,
        idempotencyKey: "idem-sale-301",
      });

      expect(saleReplay).toEqual({
        ok: true,
        data: {
          saleId: 301,
          pointsEarned: 4,
          pointsRedeemed: 0,
          discountCentimes: 0,
          netPaidCentimes: 4500,
          balanceAfter: 84,
          carryAfterCentimes: 500,
          idempotentReplay: true,
        },
      });

      rpcMock.mockResolvedValueOnce({
        data: {
          refund_id: 401,
          sale_status: "refunded",
          points_reversed: 4,
          points_restored: 0,
          debt_points_added: 0,
          idempotent_replay: true,
        },
        error: null,
      });

      const refundReplay = await processSaleRefundForManager({
        saleId: 301,
        refundedCentimes: 4500,
        reason: "Full return",
        idempotencyKey: "idem-refund-401",
      });

      expect(refundReplay).toEqual({
        ok: true,
        data: {
          refundId: 401,
          saleStatus: "refunded",
          pointsReversed: 4,
          pointsRestored: 0,
          debtPointsAdded: 0,
          balanceAfter: null,
          carryAfterCentimes: null,
          idempotentReplay: true,
        },
      });
    });

    it("releases reward holds and revalidates /club, /club/wallet, and /club/card via Server Actions", async () => {
      requireMemberMock.mockResolvedValue(buildMemberContext());

      rpcMock.mockResolvedValueOnce({
        data: {
          hold_id: 77,
          token: "frog_r_0123456789abcdef0123456789abcdef0123456789abcdef",
          status: "reserved",
          expires_at: "2026-12-29T00:10:00.000Z",
          points_reserved: 20,
          discount_centimes: 1000,
          min_spend_centimes: 3500,
          eligible_scopes: ["drink", "food"],
          idempotent_replay: false,
        },
        error: null,
      });

      const reserveActionRes = await reserveRewardHoldAction({
        rewardId: 1,
        idempotencyKey: "idem-action-reserve",
      });

      expect(reserveActionRes.ok).toBe(true);
      expect(revalidatePathMock).toHaveBeenCalledWith("/club");
      expect(revalidatePathMock).toHaveBeenCalledWith("/club/wallet");
      expect(revalidatePathMock).toHaveBeenCalledWith("/club/card");

      vi.clearAllMocks();

      rpcMock.mockResolvedValueOnce({
        data: { hold_id: 77, status: "released" },
        error: null,
      });

      const releaseActionRes = await releaseRewardHoldAction({ holdId: 77 });
      expect(releaseActionRes).toEqual({
        ok: true,
        data: { holdId: 77, status: "released" },
      });
      expect(revalidatePathMock).toHaveBeenCalledWith("/club");
      expect(revalidatePathMock).toHaveBeenCalledWith("/club/wallet");
      expect(revalidatePathMock).toHaveBeenCalledWith("/club/card");

      // Also verify direct injected-deps path works cleanly
      vi.clearAllMocks();
      const customRpc = vi.fn(async () => ({
        data: { hold_id: 77, status: "released" },
        error: null,
      }));
      const injectedRelease = await releaseRewardHoldForMember(
        { holdId: 77 },
        {
          requireMember: async () => buildMemberContext(),
          createClient: async () =>
            ({ rpc: customRpc }) as unknown as LoyaltySupabaseClient,
        },
      );
      expect(injectedRelease.ok).toBe(true);
      expect(customRpc).toHaveBeenCalledWith("release_reward_hold", {
        p_hold_id: 77,
      });
    });
  });
});
