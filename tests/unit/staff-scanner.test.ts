import { describe, expect, it, vi } from "vitest";
import type { MemberContext } from "@/lib/auth/session";
import type { LoyaltySupabaseClient } from "@/lib/loyalty/server";
import {
  counterSaleInputSchema,
  parseMadInputToCentimes,
  reconcileManualSaleInputSchema,
  staffLookupInputSchema,
} from "@/lib/staff/schemas";
import {
  lookupMemberForStaffServer,
  reconcileManualSaleForManagerServer,
  recordCounterSaleForStaffServer,
} from "@/lib/staff/server";

function buildMemberContext(
  staffRoles: MemberContext["staffRoles"] = [],
): MemberContext {
  return {
    userId: "00000000-0000-4000-8000-000000000001",
    email: "staff@demo.ma",
    profile: {
      id: "00000000-0000-4000-8000-000000000001",
      full_name: "Alex Morgan",
      phone: "+212600004321",
      preferred_locale: "fr",
      birthday_day: null,
      birthday_month: null,
      created_at: "2026-12-01T00:00:00Z",
      updated_at: "2026-12-01T00:00:00Z",
    },
    membership: {
      id: 10,
      user_id: "00000000-0000-4000-8000-000000000001",
      member_code: "FROG-DEMO01",
      status: "active",
      tier_label: "Pond Member",
      joined_at: "2026-12-01T00:00:00Z",
      updated_at: "2026-12-01T00:00:00Z",
    },
    loyaltyAccount: {
      id: 10,
      membership_id: 10,
      points_available: 40,
      points_held: 0,
      lifetime_points_earned: 100,
      spend_carry_centimes: 500,
      negative_debt_points: 0,
      updated_at: "2026-12-01T00:00:00Z",
    },
    staffRoles,
  };
}

function makeStaffRole(
  role: "barista" | "manager" | "admin",
  storeId: number | null,
  isActive = true,
): MemberContext["staffRoles"][number] {
  return {
    id: 1,
    user_id: "00000000-0000-4000-8000-000000000001",
    role,
    store_id: storeId,
    is_active: isActive,
    granted_by: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  };
}

function buildMockRpcClient(
  rpcImpl: (
    fn: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: unknown }>,
) {
  const rpc = vi.fn(rpcImpl);
  return {
    client: { rpc } as unknown as LoyaltySupabaseClient,
    rpc,
  };
}

describe("Staff Scanner & Saphir Manual Reconciliation (P09-01A)", () => {
  describe("parseMadInputToCentimes", () => {
    it("parses valid MAD integer and decimal strings into exact centimes", () => {
      expect(parseMadInputToCentimes("45")).toBe(4500);
      expect(parseMadInputToCentimes("45,50")).toBe(4550);
      expect(parseMadInputToCentimes("45.5")).toBe(4550);
      expect(parseMadInputToCentimes("0")).toBe(0);
      expect(parseMadInputToCentimes("0.05")).toBe(5);
      expect(parseMadInputToCentimes("1.15")).toBe(115);
      expect(parseMadInputToCentimes("19.99")).toBe(1999);
      expect(parseMadInputToCentimes("0.29")).toBe(29);
      expect(parseMadInputToCentimes("  120,00  ")).toBe(12000);
    });

    it("rejects negative values, >2 decimals, safe-integer overflow, non-numeric, and malformed inputs", () => {
      expect(parseMadInputToCentimes("-10")).toBeNull();
      expect(parseMadInputToCentimes("45.123")).toBeNull();
      expect(parseMadInputToCentimes("45,123")).toBeNull();
      expect(parseMadInputToCentimes("9999999999999999")).toBeNull();
      expect(parseMadInputToCentimes("abc")).toBeNull();
      expect(parseMadInputToCentimes("")).toBeNull();
      expect(parseMadInputToCentimes("   ")).toBeNull();
      expect(parseMadInputToCentimes("45.")).toBeNull();
      expect(parseMadInputToCentimes(".50")).toBeNull();
      expect(parseMadInputToCentimes("1e3")).toBeNull();
    });
  });

  describe("Zod input validation schemas", () => {
    it("rejects invalid staffLookupInputSchema payloads", () => {
      expect(
        staffLookupInputSchema.safeParse({ query: "ab", storeId: 1 }).success,
      ).toBe(false);
      expect(
        staffLookupInputSchema.safeParse({ query: "   ", storeId: 1 }).success,
      ).toBe(false);
      expect(
        staffLookupInputSchema.safeParse({
          query: "x".repeat(121),
          storeId: 1,
        }).success,
      ).toBe(false);
      expect(
        staffLookupInputSchema.safeParse({ query: "FROG-001", storeId: 0 })
          .success,
      ).toBe(false);
      expect(
        staffLookupInputSchema.safeParse({ query: "FROG-001", storeId: 1.5 })
          .success,
      ).toBe(false);
    });

    it("rejects invalid counterSaleInputSchema payloads", () => {
      const baseValid = {
        storeId: 1,
        membershipId: 10,
        externalReceiptId: "SAPH-2026-0001",
        eligibleCafeCentimes: 4500,
        eligibleMerchCentimes: 0,
        nonEligibleCentimes: 0,
        redemptionHoldId: null,
        idempotencyKey: "sale-idem-0001",
      };

      expect(counterSaleInputSchema.safeParse(baseValid).success).toBe(true);

      // Zero gross total
      expect(
        counterSaleInputSchema.safeParse({
          ...baseValid,
          eligibleCafeCentimes: 0,
        }).success,
      ).toBe(false);

      // Negative amount
      expect(
        counterSaleInputSchema.safeParse({
          ...baseValid,
          eligibleCafeCentimes: -100,
        }).success,
      ).toBe(false);

      // Empty receipt ID
      expect(
        counterSaleInputSchema.safeParse({
          ...baseValid,
          externalReceiptId: "   ",
        }).success,
      ).toBe(false);

      // Short idempotency key
      expect(
        counterSaleInputSchema.safeParse({
          ...baseValid,
          idempotencyKey: "abc",
        }).success,
      ).toBe(false);

      // Invalid storeId / membershipId / redemptionHoldId
      expect(
        counterSaleInputSchema.safeParse({ ...baseValid, storeId: 0 }).success,
      ).toBe(false);
      expect(
        counterSaleInputSchema.safeParse({ ...baseValid, membershipId: -5 })
          .success,
      ).toBe(false);
      expect(
        counterSaleInputSchema.safeParse({ ...baseValid, redemptionHoldId: 0 })
          .success,
      ).toBe(false);
    });

    it("rejects invalid reconcileManualSaleInputSchema payloads", () => {
      expect(
        reconcileManualSaleInputSchema.safeParse({ saleId: 0 }).success,
      ).toBe(false);
      expect(
        reconcileManualSaleInputSchema.safeParse({ saleId: -1 }).success,
      ).toBe(false);
      expect(
        reconcileManualSaleInputSchema.safeParse({
          saleId: 42,
          note: "n".repeat(241),
        }).success,
      ).toBe(false);
      expect(
        reconcileManualSaleInputSchema.safeParse({
          saleId: 42,
          note: "Matched Z-report #12",
        }).success,
      ).toBe(true);
    });
  });

  describe("RBAC enforcement & store scoping", () => {
    it("blocks non-staff members on lookupMemberForStaffServer and recordCounterSaleForStaffServer", async () => {
      const nonStaffCtx = buildMemberContext([]);
      const { client, rpc } = buildMockRpcClient(async () => ({
        data: null,
        error: null,
      }));

      const lookupRes = await lookupMemberForStaffServer(
        { query: "FROG-DEMO01", storeId: 1 },
        {
          requireStaffRole: async () => nonStaffCtx,
          createClient: async () => client,
        },
      );
      expect(lookupRes.ok).toBe(false);
      if (!lookupRes.ok) {
        expect(lookupRes.error.code).toBe("unauthorized");
        expect(lookupRes.error.sqlstate).toBe("42501");
      }

      const saleRes = await recordCounterSaleForStaffServer(
        {
          storeId: 1,
          membershipId: 10,
          externalReceiptId: "SAPH-001",
          eligibleCafeCentimes: 4500,
          idempotencyKey: "sale-key-0001",
        },
        {
          requireStaffRole: async () => nonStaffCtx,
          createClient: async () => client,
        },
      );
      expect(saleRes.ok).toBe(false);
      if (!saleRes.ok) {
        expect(saleRes.error.code).toBe("unauthorized");
        expect(saleRes.error.sqlstate).toBe("42501");
      }

      expect(rpc).not.toHaveBeenCalled();
    });

    it("allows barista for assigned store 1 but blocks store 2", async () => {
      const baristaStore1 = buildMemberContext([makeStaffRole("barista", 1)]);
      const { client, rpc } = buildMockRpcClient(async (fn) => {
        if (fn === "lookup_member_for_staff") {
          return {
            data: {
              lookup_kind: "member_code",
              membership_id: 10,
              member_code: "FROG-DEMO01",
              status: "active",
              full_name: "Alex Morgan",
              masked_phone: "***4321",
              points_available: 40,
              points_held: 0,
              spend_carry_centimes: 500,
              negative_debt_points: 0,
              active_hold: null,
            },
            error: null,
          };
        }
        return {
          data: {
            sale_id: 99,
            points_earned: 4,
            points_redeemed: 0,
            discount_centimes: 0,
            net_paid_centimes: 4500,
            balance_after: 44,
            carry_after_centimes: 500,
            idempotent_replay: false,
          },
          error: null,
        };
      });

      const allowedLookup = await lookupMemberForStaffServer(
        { query: "FROG-DEMO01", storeId: 1 },
        {
          requireStaffRole: async () => baristaStore1,
          createClient: async () => client,
        },
      );
      expect(allowedLookup.ok).toBe(true);

      const blockedLookup = await lookupMemberForStaffServer(
        { query: "FROG-DEMO01", storeId: 2 },
        {
          requireStaffRole: async () => baristaStore1,
          createClient: async () => client,
        },
      );
      expect(blockedLookup.ok).toBe(false);
      if (!blockedLookup.ok) {
        expect(blockedLookup.error.code).toBe("unauthorized");
        expect(blockedLookup.error.sqlstate).toBe("42501");
      }

      const allowedSale = await recordCounterSaleForStaffServer(
        {
          storeId: 1,
          membershipId: 10,
          externalReceiptId: "SAPH-002",
          eligibleCafeCentimes: 4500,
          idempotencyKey: "sale-key-0002",
        },
        {
          requireStaffRole: async () => baristaStore1,
          createClient: async () => client,
        },
      );
      expect(allowedSale.ok).toBe(true);

      const blockedSale = await recordCounterSaleForStaffServer(
        {
          storeId: 2,
          membershipId: 10,
          externalReceiptId: "SAPH-003",
          eligibleCafeCentimes: 4500,
          idempotencyKey: "sale-key-0003",
        },
        {
          requireStaffRole: async () => baristaStore1,
          createClient: async () => client,
        },
      );
      expect(blockedSale.ok).toBe(false);
      if (!blockedSale.ok) {
        expect(blockedSale.error.code).toBe("unauthorized");
        expect(blockedSale.error.sqlstate).toBe("42501");
      }

      expect(rpc).toHaveBeenCalledTimes(2);
    });

    it("blocks barista and authorizes manager on reconcileManualSaleForManagerServer", async () => {
      const baristaCtx = buildMemberContext([makeStaffRole("barista", 1)]);
      const managerCtx = buildMemberContext([makeStaffRole("manager", 1)]);
      const { client, rpc } = buildMockRpcClient(async () => ({
        data: {
          sale_id: 77,
          reconciled_at: "2026-12-29T01:15:00Z",
          reconciled_by: managerCtx.userId,
          already_reconciled: false,
        },
        error: null,
      }));

      const baristaRes = await reconcileManualSaleForManagerServer(
        { saleId: 77, note: "Attempt by barista" },
        {
          requireStaffRole: async () => baristaCtx,
          createClient: async () => client,
        },
      );
      expect(baristaRes.ok).toBe(false);
      if (!baristaRes.ok) {
        expect(baristaRes.error.code).toBe("unauthorized");
        expect(baristaRes.error.sqlstate).toBe("42501");
      }
      expect(rpc).not.toHaveBeenCalled();

      const managerRes = await reconcileManualSaleForManagerServer(
        { saleId: 77, note: "Matched Saphir Z-report #18" },
        {
          requireStaffRole: async () => managerCtx,
          createClient: async () => client,
        },
      );
      expect(managerRes).toEqual({
        ok: true,
        data: {
          saleId: 77,
          reconciledAt: "2026-12-29T01:15:00Z",
          reconciledBy: managerCtx.userId,
          alreadyReconciled: false,
        },
      });
      expect(rpc).toHaveBeenCalledWith("reconcile_manual_sale", {
        p_sale_id: 77,
        p_note: "Matched Saphir Z-report #18",
      });
    });

    it("handles idempotent replay and P0001 non-manual sale rejection in reconcileManualSaleForManagerServer", async () => {
      const managerCtx = buildMemberContext([makeStaffRole("manager", 1)]);
      const { client: replayClient } = buildMockRpcClient(async () => ({
        data: {
          sale_id: 77,
          reconciled_at: "2026-12-29T01:15:00Z",
          reconciled_by: managerCtx.userId,
          already_reconciled: true,
        },
        error: null,
      }));

      const replayRes = await reconcileManualSaleForManagerServer(
        { saleId: 77 },
        {
          requireStaffRole: async () => managerCtx,
          createClient: async () => replayClient,
        },
      );
      expect(replayRes).toEqual({
        ok: true,
        data: {
          saleId: 77,
          reconciledAt: "2026-12-29T01:15:00Z",
          reconciledBy: managerCtx.userId,
          alreadyReconciled: true,
        },
      });

      const { client: errorClient } = buildMockRpcClient(async () => ({
        data: null,
        error: {
          code: "P0001",
          message: "Only staff_manual sales can be manually reconciled",
        },
      }));

      const errorRes = await reconcileManualSaleForManagerServer(
        { saleId: 88 },
        {
          requireStaffRole: async () => managerCtx,
          createClient: async () => errorClient,
        },
      );
      expect(errorRes.ok).toBe(false);
      if (!errorRes.ok) {
        expect(errorRes.error.code).toBe("business_rule");
        expect(errorRes.error.sqlstate).toBe("P0001");
      }
    });
  });

  describe("Minimal PII projection & expired redemption QR handling", () => {
    it("exposes maskedPhone only and strips raw email/phone fields from lookupMemberForStaffServer", async () => {
      const baristaCtx = buildMemberContext([makeStaffRole("barista", 1)]);
      const { client } = buildMockRpcClient(async () => ({
        data: {
          lookup_kind: "redemption_qr",
          membership_id: 10,
          member_code: "FROG-DEMO01",
          status: "active",
          full_name: "Alex Morgan",
          masked_phone: "***4321",
          email: "should-never-leak@demo.ma",
          phone: "+212600004321",
          points_available: 20,
          points_held: 20,
          spend_carry_centimes: 500,
          negative_debt_points: 1,
          active_hold: {
            hold_id: 55,
            reward_id: 1,
            points_reserved: 20,
            discount_centimes: 1000,
            min_spend_centimes: 3500,
            eligible_scopes: ["drink", "food"],
            expires_at: "2026-12-29T01:30:00Z",
          },
        },
        error: null,
      }));

      const res = await lookupMemberForStaffServer(
        { query: "frog_r_opaque_token_example", storeId: 1 },
        {
          requireStaffRole: async () => baristaCtx,
          createClient: async () => client,
        },
      );

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data).toEqual({
          lookupKind: "redemption_qr",
          membershipId: 10,
          memberCode: "FROG-DEMO01",
          status: "active",
          fullName: "Alex Morgan",
          maskedPhone: "***4321",
          pointsAvailable: 20,
          pointsHeld: 20,
          spendCarryCentimes: 500,
          negativeDebtPoints: 1,
          activeHold: {
            holdId: 55,
            rewardId: 1,
            pointsReserved: 20,
            discountCentimes: 1000,
            minSpendCentimes: 3500,
            eligibleScopes: ["drink", "food"],
            expiresAt: "2026-12-29T01:30:00Z",
          },
        });
        expect("email" in res.data).toBe(false);
        expect("phone" in res.data).toBe(false);
      }
    });

    it("maps expired redemption QR SQLSTATE P0001 to business_rule error", async () => {
      const baristaCtx = buildMemberContext([makeStaffRole("barista", 1)]);
      const { client } = buildMockRpcClient(async () => ({
        data: null,
        error: {
          code: "P0001",
          message: "Redemption QR token is expired or no longer active",
        },
      }));

      const res = await lookupMemberForStaffServer(
        { query: "frog_r_expired_token_12345", storeId: 1 },
        {
          requireStaffRole: async () => baristaCtx,
          createClient: async () => client,
        },
      );

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error.code).toBe("business_rule");
        expect(res.error.sqlstate).toBe("P0001");
      }
    });
  });

  describe("Counter sale source enforcement & idempotency (D005)", () => {
    it("always forces source='staff_manual' and preserves idempotentReplay=true", async () => {
      const baristaCtx = buildMemberContext([makeStaffRole("barista", 1)]);
      const { client, rpc } = buildMockRpcClient(async () => ({
        data: {
          sale_id: 120,
          points_earned: 3,
          points_redeemed: 20,
          discount_centimes: 1000,
          net_paid_centimes: 3500,
          balance_after: 23,
          carry_after_centimes: 500,
          idempotent_replay: true,
        },
        error: null,
      }));

      const payloadWithSpoofedSource = {
        storeId: 1,
        membershipId: 10,
        externalReceiptId: "SAPH-2026-0099",
        eligibleCafeCentimes: 4500,
        eligibleMerchCentimes: 0,
        nonEligibleCentimes: 0,
        redemptionHoldId: 55,
        idempotencyKey: "counter-sale-idem-99",
        source: "saphir_pos",
      } as unknown as Parameters<typeof recordCounterSaleForStaffServer>[0];

      const res = await recordCounterSaleForStaffServer(
        payloadWithSpoofedSource,
        {
          requireStaffRole: async () => baristaCtx,
          createClient: async () => client,
        },
      );

      expect(res).toEqual({
        ok: true,
        data: {
          saleId: 120,
          pointsEarned: 3,
          pointsRedeemed: 20,
          discountCentimes: 1000,
          netPaidCentimes: 3500,
          balanceAfter: 23,
          carryAfterCentimes: 500,
          idempotentReplay: true,
        },
      });

      expect(rpc).toHaveBeenCalledWith(
        "record_verified_sale",
        expect.objectContaining({
          p_store_id: 1,
          p_membership_id: 10,
          p_external_receipt_id: "SAPH-2026-0099",
          p_eligible_cafe_centimes: 4500,
          p_eligible_merch_centimes: 0,
          p_non_eligible_centimes: 0,
          p_redemption_hold_id: 55,
          p_source: "staff_manual",
          p_idempotency_key: "counter-sale-idem-99",
        }),
      );
    });
  });
});
