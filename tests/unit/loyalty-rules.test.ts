import { describe, expect, it } from "vitest";
import {
  calculatePointsEarn,
  calculateRefundReversal,
  computeEligibleScopeSubtotal,
  DRAFT_LOYALTY_RULE_D004,
  DRAFT_REWARDS_D004,
  evaluateRewardEligibility,
  mapLoyaltyRuleRow,
  mapRewardRow,
  simulateCheckoutLoyalty,
} from "@/lib/loyalty/rules";
import {
  loyaltyRuleConfigSchema,
  releaseRewardHoldInputSchema,
  reserveRewardHoldInputSchema,
  rewardConfigSchema,
  type LoyaltyRuleConfig,
  type RewardConfig,
} from "@/lib/loyalty/schemas";
import type { Tables } from "@/lib/supabase/database.types";

function getDraftReward(code: string): RewardConfig {
  const found = DRAFT_REWARDS_D004.find((r) => r.code === code);
  if (!found) {
    throw new Error(`Missing draft reward ${code}`);
  }
  return found;
}

const cafe10Reward = getDraftReward("CAFE_10DH");
const cafe20Reward = getDraftReward("CAFE_20DH");
const merch30Reward = getDraftReward("MERCH_30DH");

describe("FROG Loyalty Rules Engine (D004 / D009)", () => {
  describe("Draft constants & DB row mappers", () => {
    it("keeps D004 rule and rewards strictly in draft status", () => {
      expect(DRAFT_LOYALTY_RULE_D004.status).toBe("draft");
      expect(DRAFT_LOYALTY_RULE_D004.spendStepCentimes).toBe(1000);
      expect(DRAFT_LOYALTY_RULE_D004.pointsPerStep).toBe(1);
      expect(DRAFT_LOYALTY_RULE_D004.carryRemainder).toBe(true);
      expect(DRAFT_LOYALTY_RULE_D004.maxRewardsPerSale).toBe(1);
      expect(DRAFT_LOYALTY_RULE_D004.allowStacking).toBe(false);
      expect(DRAFT_LOYALTY_RULE_D004.pointsExpiryMonths).toBeNull();

      expect(DRAFT_REWARDS_D004).toHaveLength(3);
      for (const reward of DRAFT_REWARDS_D004) {
        expect(reward.isDraft).toBe(true);
        expect(rewardConfigSchema.safeParse(reward).success).toBe(true);
      }
      expect(cafe10Reward).toMatchObject({
        pointsCost: 20,
        discountCentimes: 1000,
        minEligibleSpendCentimes: 3500,
        eligibleScopes: ["drink", "food"],
      });
      expect(cafe20Reward).toMatchObject({
        pointsCost: 40,
        discountCentimes: 2000,
        minEligibleSpendCentimes: 7000,
        eligibleScopes: ["drink", "food"],
      });
      expect(merch30Reward).toMatchObject({
        pointsCost: 60,
        discountCentimes: 3000,
        minEligibleSpendCentimes: 15000,
        eligibleScopes: ["merch"],
      });
    });

    it("maps Supabase rows into validated domain configs", () => {
      const ruleRow: Tables<"loyalty_rule_versions"> = {
        id: 1,
        version_number: 1,
        status: "draft",
        spend_step_centimes: 1000,
        points_per_step: 1,
        carry_remainder: true,
        max_rewards_per_sale: 1,
        allow_stacking: false,
        points_expiry_months: null,
        notes: "Draft D004",
        created_by: null,
        activated_at: null,
        created_at: "2026-12-01T00:00:00Z",
      };

      const mappedRule = mapLoyaltyRuleRow(ruleRow);
      expect(mappedRule).toEqual({
        id: 1,
        versionNumber: 1,
        status: "draft",
        spendStepCentimes: 1000,
        pointsPerStep: 1,
        carryRemainder: true,
        maxRewardsPerSale: 1,
        allowStacking: false,
        pointsExpiryMonths: null,
      });

      const rewardRow: Tables<"rewards"> = {
        id: 1,
        code: "CAFE_10DH",
        title_fr: "10 DH de réduction Café & Food",
        title_en: "10 DH Off Coffee & Food",
        description_fr: "Desc FR",
        description_en: "Desc EN",
        points_cost: 20,
        discount_centimes: 1000,
        min_eligible_spend_centimes: 3500,
        eligible_scopes: ["drink", "food"],
        is_active: true,
        is_draft: true,
        sort_order: 10,
        created_at: "2026-12-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
      };

      const mappedReward = mapRewardRow(rewardRow);
      expect(mappedReward).toMatchObject({
        id: 1,
        code: "CAFE_10DH",
        pointsCost: 20,
        discountCentimes: 1000,
        minEligibleSpendCentimes: 3500,
        eligibleScopes: ["drink", "food"],
        isActive: true,
        isDraft: true,
      });
    });
  });

  describe("Points earning & centime carry-forward", () => {
    it("earns 4 pts + 500c carry on 45 DH, then 4 pts + 0c carry on next 35 DH visit", () => {
      const firstVisit = calculatePointsEarn({
        eligibleNetSpendCentimes: 4500,
        carryBeforeCentimes: 0,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(firstVisit).toEqual({
        rawPointsEarned: 4,
        debtOffset: 0,
        pointsCredited: 4,
        carryBeforeCentimes: 0,
        carryAfterCentimes: 500,
        poolCentimes: 4500,
      });

      const secondVisit = calculatePointsEarn({
        eligibleNetSpendCentimes: 3500,
        carryBeforeCentimes: firstVisit.carryAfterCentimes,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(secondVisit).toEqual({
        rawPointsEarned: 4,
        debtOffset: 0,
        pointsCredited: 4,
        carryBeforeCentimes: 500,
        carryAfterCentimes: 0,
        poolCentimes: 4000,
      });
    });

    it("drops remainder when carryRemainder is false", () => {
      const noCarryRule: LoyaltyRuleConfig = {
        ...DRAFT_LOYALTY_RULE_D004,
        carryRemainder: false,
      };
      const earn = calculatePointsEarn({
        eligibleNetSpendCentimes: 4500,
        carryBeforeCentimes: 0,
        rule: noCarryRule,
      });
      expect(earn).toEqual({
        rawPointsEarned: 4,
        debtOffset: 0,
        pointsCredited: 4,
        carryBeforeCentimes: 0,
        carryAfterCentimes: 0,
        poolCentimes: 4500,
      });
    });

    it("offsets negative debt points before crediting spendable balance", () => {
      const partialDebtClear = calculatePointsEarn({
        eligibleNetSpendCentimes: 4500,
        carryBeforeCentimes: 0,
        negativeDebtPoints: 2,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(partialDebtClear.rawPointsEarned).toBe(4);
      expect(partialDebtClear.debtOffset).toBe(2);
      expect(partialDebtClear.pointsCredited).toBe(2);

      const debtExceedsEarn = calculatePointsEarn({
        eligibleNetSpendCentimes: 2500,
        carryBeforeCentimes: 0,
        negativeDebtPoints: 5,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(debtExceedsEarn.rawPointsEarned).toBe(2);
      expect(debtExceedsEarn.debtOffset).toBe(2);
      expect(debtExceedsEarn.pointsCredited).toBe(0);
      expect(debtExceedsEarn.carryAfterCentimes).toBe(500);
    });
  });

  describe("Reward minimums, category isolation & anti-stacking", () => {
    it("enforces exact minimum thresholds for CAFE_10DH (35 DH), CAFE_20DH (70 DH), and MERCH_30DH (150 DH)", () => {
      expect(
        evaluateRewardEligibility({
          reward: cafe10Reward,
          pointsAvailable: 20,
          eligibleCafeCentimes: 3500,
          eligibleMerchCentimes: 0,
          rule: DRAFT_LOYALTY_RULE_D004,
        }).eligible,
      ).toBe(true);

      const cafe10Short = evaluateRewardEligibility({
        reward: cafe10Reward,
        pointsAvailable: 20,
        eligibleCafeCentimes: 3499,
        eligibleMerchCentimes: 0,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(cafe10Short.eligible).toBe(false);
      expect(cafe10Short.reasons).toContain("below_minimum_spend");
      expect(cafe10Short.shortfallCentimes).toBe(1);

      expect(
        evaluateRewardEligibility({
          reward: cafe20Reward,
          pointsAvailable: 40,
          eligibleCafeCentimes: 7000,
          eligibleMerchCentimes: 0,
          rule: DRAFT_LOYALTY_RULE_D004,
        }).eligible,
      ).toBe(true);
      expect(
        evaluateRewardEligibility({
          reward: cafe20Reward,
          pointsAvailable: 40,
          eligibleCafeCentimes: 6999,
          eligibleMerchCentimes: 0,
          rule: DRAFT_LOYALTY_RULE_D004,
        }).reasons,
      ).toContain("below_minimum_spend");

      expect(
        evaluateRewardEligibility({
          reward: merch30Reward,
          pointsAvailable: 60,
          eligibleCafeCentimes: 0,
          eligibleMerchCentimes: 15000,
          rule: DRAFT_LOYALTY_RULE_D004,
        }).eligible,
      ).toBe(true);
      expect(
        evaluateRewardEligibility({
          reward: merch30Reward,
          pointsAvailable: 60,
          eligibleCafeCentimes: 0,
          eligibleMerchCentimes: 14999,
          rule: DRAFT_LOYALTY_RULE_D004,
        }).reasons,
      ).toContain("below_minimum_spend");
    });

    it("isolates café rewards from merch-only baskets and merch rewards from café-only baskets", () => {
      const cafeOnMerchOnly = evaluateRewardEligibility({
        reward: cafe10Reward,
        pointsAvailable: 100,
        eligibleCafeCentimes: 0,
        eligibleMerchCentimes: 20000,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(cafeOnMerchOnly.eligible).toBe(false);
      expect(cafeOnMerchOnly.eligibleSubtotalCentimes).toBe(0);
      expect(cafeOnMerchOnly.reasons).toContain("ineligible_category");

      const merchOnCafeOnly = evaluateRewardEligibility({
        reward: merch30Reward,
        pointsAvailable: 100,
        eligibleCafeCentimes: 20000,
        eligibleMerchCentimes: 0,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(merchOnCafeOnly.eligible).toBe(false);
      expect(merchOnCafeOnly.eligibleSubtotalCentimes).toBe(0);
      expect(merchOnCafeOnly.reasons).toContain("ineligible_category");
    });

    it("counts only eligible scope subtotal in mixed baskets without double-counting drink+food", () => {
      expect(
        computeEligibleScopeSubtotal({
          eligibleCafeCentimes: 4500,
          eligibleMerchCentimes: 15000,
          eligibleScopes: ["drink", "food"],
        }),
      ).toBe(4500);

      // Mixed basket: 30 DH cafe + 200 DH merch -> CAFE_10DH requires 35 DH cafe
      const mixedCafeCheck = evaluateRewardEligibility({
        reward: cafe10Reward,
        pointsAvailable: 100,
        eligibleCafeCentimes: 3000,
        eligibleMerchCentimes: 20000,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(mixedCafeCheck.eligible).toBe(false);
      expect(mixedCafeCheck.eligibleSubtotalCentimes).toBe(3000);
      expect(mixedCafeCheck.shortfallCentimes).toBe(500);
      expect(mixedCafeCheck.reasons).toEqual(["below_minimum_spend"]);

      // Mixed basket: 100 DH cafe + 100 DH merch -> MERCH_30DH requires 150 DH merch
      const mixedMerchCheck = evaluateRewardEligibility({
        reward: merch30Reward,
        pointsAvailable: 100,
        eligibleCafeCentimes: 10000,
        eligibleMerchCentimes: 10000,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(mixedMerchCheck.eligible).toBe(false);
      expect(mixedMerchCheck.eligibleSubtotalCentimes).toBe(10000);
      expect(mixedMerchCheck.shortfallCentimes).toBe(5000);
      expect(mixedMerchCheck.reasons).toEqual(["below_minimum_spend"]);
    });

    it("rejects redemption when discount exceeds eligible subtotal, active hold exists, points are low, or reward is inactive", () => {
      const lowMinReward: RewardConfig = {
        ...cafe10Reward,
        minEligibleSpendCentimes: 0,
      };
      const discountTooHigh = evaluateRewardEligibility({
        reward: lowMinReward,
        pointsAvailable: 50,
        eligibleCafeCentimes: 800,
        eligibleMerchCentimes: 0,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(discountTooHigh.eligible).toBe(false);
      expect(discountTooHigh.reasons).toEqual(["discount_exceeds_subtotal"]);
      expect(discountTooHigh.maxDiscountApplicableCentimes).toBe(800);

      const activeHold = evaluateRewardEligibility({
        reward: cafe10Reward,
        pointsAvailable: 50,
        eligibleCafeCentimes: 4500,
        eligibleMerchCentimes: 0,
        activeHoldCount: 1,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(activeHold.eligible).toBe(false);
      expect(activeHold.reasons).toEqual(["active_hold_exists"]);

      const lowPoints = evaluateRewardEligibility({
        reward: cafe10Reward,
        pointsAvailable: 15,
        eligibleCafeCentimes: 4500,
        eligibleMerchCentimes: 0,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(lowPoints.eligible).toBe(false);
      expect(lowPoints.pointsShortfall).toBe(5);
      expect(lowPoints.reasons).toEqual(["insufficient_points"]);

      const inactive = evaluateRewardEligibility({
        reward: { ...cafe10Reward, isActive: false },
        pointsAvailable: 50,
        eligibleCafeCentimes: 4500,
        eligibleMerchCentimes: 0,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(inactive.eligible).toBe(false);
      expect(inactive.reasons).toEqual(["reward_inactive"]);
    });
  });

  describe("Combined checkout simulation (earn + redeem)", () => {
    it("simulates 45 DH Pistachio Frog with CAFE_10DH -> 35 DH net paid -> 3 pts + 500c carry", () => {
      const sim = simulateCheckoutLoyalty({
        eligibleCafeCentimes: 4500,
        eligibleMerchCentimes: 0,
        carryBeforeCentimes: 0,
        pointsAvailable: 20,
        reward: cafe10Reward,
        rule: DRAFT_LOYALTY_RULE_D004,
      });

      expect(sim.grossCentimes).toBe(4500);
      expect(sim.discountCentimes).toBe(1000);
      expect(sim.netPaidCentimes).toBe(3500);
      expect(sim.eligibleNetSpendCentimes).toBe(3500);
      expect(sim.pointsRedeemed).toBe(20);
      expect(sim.rewardEligibility?.eligible).toBe(true);
      expect(sim.earn).toEqual({
        rawPointsEarned: 3,
        debtOffset: 0,
        pointsCredited: 3,
        carryBeforeCentimes: 0,
        carryAfterCentimes: 500,
        poolCentimes: 3500,
      });
    });

    it("excludes nonEligibleCentimes from earned points and applies debt offset in checkout", () => {
      const sim = simulateCheckoutLoyalty({
        eligibleCafeCentimes: 4500,
        eligibleMerchCentimes: 0,
        nonEligibleCentimes: 2000,
        carryBeforeCentimes: 500,
        pointsAvailable: 0,
        negativeDebtPoints: 2,
        rule: DRAFT_LOYALTY_RULE_D004,
      });

      expect(sim.grossCentimes).toBe(6500);
      expect(sim.discountCentimes).toBe(0);
      expect(sim.netPaidCentimes).toBe(6500);
      expect(sim.eligibleNetSpendCentimes).toBe(4500);
      expect(sim.rewardEligibility).toBeNull();
      expect(sim.earn).toEqual({
        rawPointsEarned: 5,
        debtOffset: 2,
        pointsCredited: 3,
        carryBeforeCentimes: 500,
        carryAfterCentimes: 0,
        poolCentimes: 5000,
      });
    });
  });

  describe("Partial & full refund reversals (D009)", () => {
    it("recomputes remaining points and carry across partial refunds", () => {
      // Original sale: 45 DH (4500c), carryBefore 0 -> 4 pts earned
      const partial1 = calculateRefundReversal({
        saleEligibleNetSpendCentimes: 4500,
        salePointsEarned: 4,
        saleCarryBeforeCentimes: 0,
        saleNetPaidCentimes: 4500,
        refundCentimes: 2000,
        pointsAvailable: 4,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(partial1).toEqual({
        totalRefundedCentimes: 2000,
        remainingEligibleCentimes: 2500,
        recomputedEarned: 2,
        newCarryCentimes: 500,
        pointsToReverse: 2,
        deductAvailable: 2,
        debtAdded: 0,
        balanceAfter: 2,
      });

      // Second partial refund for remaining 25 DH (2500c)
      const partial2 = calculateRefundReversal({
        saleEligibleNetSpendCentimes: 4500,
        salePointsEarned: 4,
        saleCarryBeforeCentimes: 0,
        saleNetPaidCentimes: 4500,
        previouslyRefundedCentimes: 2000,
        previouslyReversedPoints: 2,
        refundCentimes: 2500,
        pointsAvailable: 2,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(partial2).toEqual({
        totalRefundedCentimes: 4500,
        remainingEligibleCentimes: 0,
        recomputedEarned: 0,
        newCarryCentimes: 0,
        pointsToReverse: 2,
        deductAvailable: 2,
        debtAdded: 0,
        balanceAfter: 0,
      });
    });

    it("protects spendable balance >= 0 and records negative debt when points were already spent", () => {
      const fullRefundAfterSpend = calculateRefundReversal({
        saleEligibleNetSpendCentimes: 4500,
        salePointsEarned: 4,
        saleCarryBeforeCentimes: 0,
        saleNetPaidCentimes: 4500,
        refundCentimes: 4500,
        pointsAvailable: 1,
        rule: DRAFT_LOYALTY_RULE_D004,
      });

      expect(fullRefundAfterSpend).toEqual({
        totalRefundedCentimes: 4500,
        remainingEligibleCentimes: 0,
        recomputedEarned: 0,
        newCarryCentimes: 0,
        pointsToReverse: 4,
        deductAvailable: 1,
        debtAdded: 3,
        balanceAfter: 0,
      });
    });

    it("rejects refunds that exceed saleNetPaidCentimes or are non-positive", () => {
      expect(() =>
        calculateRefundReversal({
          saleEligibleNetSpendCentimes: 4500,
          salePointsEarned: 4,
          saleCarryBeforeCentimes: 0,
          saleNetPaidCentimes: 4500,
          previouslyRefundedCentimes: 3000,
          previouslyReversedPoints: 3,
          refundCentimes: 1501,
          pointsAvailable: 1,
          rule: DRAFT_LOYALTY_RULE_D004,
        }),
      ).toThrow(RangeError);

      expect(() =>
        calculateRefundReversal({
          saleEligibleNetSpendCentimes: 4500,
          salePointsEarned: 4,
          saleCarryBeforeCentimes: 0,
          saleNetPaidCentimes: 4500,
          refundCentimes: 0,
          pointsAvailable: 4,
          rule: DRAFT_LOYALTY_RULE_D004,
        }),
      ).toThrow(RangeError);
    });
  });

  describe("Input guards & Zod schema validation", () => {
    it("throws RangeError on floating-point or negative centimes and zero-gross sales", () => {
      expect(() =>
        calculatePointsEarn({
          eligibleNetSpendCentimes: 45.5,
          carryBeforeCentimes: 0,
          rule: DRAFT_LOYALTY_RULE_D004,
        }),
      ).toThrow(RangeError);

      expect(() =>
        calculatePointsEarn({
          eligibleNetSpendCentimes: -100,
          carryBeforeCentimes: 0,
          rule: DRAFT_LOYALTY_RULE_D004,
        }),
      ).toThrow(RangeError);

      expect(() =>
        simulateCheckoutLoyalty({
          eligibleCafeCentimes: 0,
          eligibleMerchCentimes: 0,
          nonEligibleCentimes: 0,
          carryBeforeCentimes: 0,
          pointsAvailable: 20,
          rule: DRAFT_LOYALTY_RULE_D004,
        }),
      ).toThrow(RangeError);

      expect(() =>
        simulateCheckoutLoyalty({
          eligibleCafeCentimes: 2000,
          eligibleMerchCentimes: 0,
          carryBeforeCentimes: 0,
          pointsAvailable: 50,
          reward: cafe10Reward,
          rule: DRAFT_LOYALTY_RULE_D004,
        }),
      ).toThrow(/not eligible/i);
    });

    it("enforces anti-stacking and positive integer invariants in loyaltyRuleConfigSchema", () => {
      expect(
        loyaltyRuleConfigSchema.safeParse(DRAFT_LOYALTY_RULE_D004).success,
      ).toBe(true);

      expect(
        loyaltyRuleConfigSchema.safeParse({
          ...DRAFT_LOYALTY_RULE_D004,
          allowStacking: true,
        }).success,
      ).toBe(false);

      expect(
        loyaltyRuleConfigSchema.safeParse({
          ...DRAFT_LOYALTY_RULE_D004,
          maxRewardsPerSale: 2,
        }).success,
      ).toBe(false);

      expect(
        loyaltyRuleConfigSchema.safeParse({
          ...DRAFT_LOYALTY_RULE_D004,
          spendStepCentimes: 0,
        }).success,
      ).toBe(false);

      expect(
        loyaltyRuleConfigSchema.safeParse({
          ...DRAFT_LOYALTY_RULE_D004,
          versionNumber: 0,
        }).success,
      ).toBe(false);
    });

    it("validates reward, hold reservation, and hold release Zod schemas", () => {
      expect(
        rewardConfigSchema.safeParse({
          ...cafe10Reward,
          eligibleScopes: [],
        }).success,
      ).toBe(false);

      const validHold = reserveRewardHoldInputSchema.safeParse({
        rewardId: 1,
        idempotencyKey: "  hold-key-1234  ",
      });
      expect(validHold.success).toBe(true);
      if (validHold.success) {
        expect(validHold.data.idempotencyKey).toBe("hold-key-1234");
      }

      expect(
        reserveRewardHoldInputSchema.safeParse({
          rewardId: 0,
          idempotencyKey: "abc",
        }).success,
      ).toBe(false);

      expect(releaseRewardHoldInputSchema.safeParse({ holdId: 42 }).success).toBe(
        true,
      );
      expect(releaseRewardHoldInputSchema.safeParse({ holdId: -1 }).success).toBe(
        false,
      );
    });
  });
});
