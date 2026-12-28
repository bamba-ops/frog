import type { Tables } from "@/lib/supabase/database.types";
import {
  type LoyaltyRuleConfig,
  type LoyaltyScope,
  type RewardConfig,
  loyaltyRuleConfigSchema,
  rewardConfigSchema,
} from "./schemas";

export type RewardIneligibilityReason =
  | "reward_inactive"
  | "active_hold_exists"
  | "insufficient_points"
  | "ineligible_category"
  | "below_minimum_spend"
  | "discount_exceeds_subtotal";

export interface PointsEarnInput {
  eligibleNetSpendCentimes: number;
  carryBeforeCentimes: number;
  negativeDebtPoints?: number;
  rule: LoyaltyRuleConfig;
}

export interface PointsEarnResult {
  rawPointsEarned: number;
  debtOffset: number;
  pointsCredited: number;
  carryBeforeCentimes: number;
  carryAfterCentimes: number;
  poolCentimes: number;
}

export interface EligibleScopeSubtotalInput {
  eligibleCafeCentimes: number;
  eligibleMerchCentimes: number;
  eligibleScopes: readonly LoyaltyScope[];
}

export interface RewardEligibilityInput {
  reward: RewardConfig;
  pointsAvailable: number;
  eligibleCafeCentimes: number;
  eligibleMerchCentimes: number;
  activeHoldCount?: number;
  rule: LoyaltyRuleConfig;
}

export interface RewardEligibilityResult {
  eligible: boolean;
  reasons: RewardIneligibilityReason[];
  eligibleSubtotalCentimes: number;
  shortfallCentimes: number;
  pointsShortfall: number;
  maxDiscountApplicableCentimes: number;
}

export interface CheckoutSimulationInput {
  eligibleCafeCentimes: number;
  eligibleMerchCentimes: number;
  nonEligibleCentimes?: number;
  carryBeforeCentimes: number;
  pointsAvailable: number;
  negativeDebtPoints?: number;
  activeHoldCount?: number;
  reward?: RewardConfig | null;
  rule: LoyaltyRuleConfig;
}

export interface CheckoutSimulationResult {
  grossCentimes: number;
  discountCentimes: number;
  netPaidCentimes: number;
  eligibleNetSpendCentimes: number;
  pointsRedeemed: number;
  earn: PointsEarnResult;
  rewardEligibility: RewardEligibilityResult | null;
}

export interface RefundReversalInput {
  saleEligibleNetSpendCentimes: number;
  salePointsEarned: number;
  saleCarryBeforeCentimes: number;
  saleNetPaidCentimes: number;
  previouslyRefundedCentimes?: number;
  previouslyReversedPoints?: number;
  refundCentimes: number;
  pointsAvailable: number;
  rule: LoyaltyRuleConfig;
}

export interface RefundReversalResult {
  totalRefundedCentimes: number;
  remainingEligibleCentimes: number;
  recomputedEarned: number;
  newCarryCentimes: number;
  pointsToReverse: number;
  deductAvailable: number;
  debtAdded: number;
  balanceAfter: number;
}

/**
 * Proposed D004 MVP loyalty rule.
 * Strictly marked `draft` until CEO sign-off before production activation.
 */
export const DRAFT_LOYALTY_RULE_D004: LoyaltyRuleConfig = {
  versionNumber: 1,
  status: "draft",
  spendStepCentimes: 1000,
  pointsPerStep: 1,
  carryRemainder: true,
  maxRewardsPerSale: 1,
  allowStacking: false,
  pointsExpiryMonths: null,
};

/**
 * Proposed D004 reward tiers matching `supabase/seed.sql`.
 * All entries remain `isDraft: true` until commercial sign-off.
 */
export const DRAFT_REWARDS_D004: readonly RewardConfig[] = [
  {
    id: 1,
    code: "CAFE_10DH",
    titleFr: "10 DH de réduction Café & Food",
    titleEn: "10 DH Off Coffee & Food",
    descriptionFr:
      "Valable sur les boissons et plats éligibles dès 35 DH d'achat.",
    descriptionEn:
      "Valid on eligible drinks and food on orders of 35 DH or more.",
    pointsCost: 20,
    discountCentimes: 1000,
    minEligibleSpendCentimes: 3500,
    eligibleScopes: ["drink", "food"],
    isActive: true,
    isDraft: true,
    sortOrder: 10,
  },
  {
    id: 2,
    code: "CAFE_20DH",
    titleFr: "20 DH de réduction Café & Food",
    titleEn: "20 DH Off Coffee & Food",
    descriptionFr:
      "Valable sur les boissons et plats éligibles dès 70 DH d'achat.",
    descriptionEn:
      "Valid on eligible drinks and food on orders of 70 DH or more.",
    pointsCost: 40,
    discountCentimes: 2000,
    minEligibleSpendCentimes: 7000,
    eligibleScopes: ["drink", "food"],
    isActive: true,
    isDraft: true,
    sortOrder: 20,
  },
  {
    id: 3,
    code: "MERCH_30DH",
    titleFr: "30 DH de réduction Merch FROG",
    titleEn: "30 DH Off FROG Merch",
    descriptionFr:
      "Valable sur le merchandising en boutique dès 150 DH d'achat.",
    descriptionEn:
      "Valid on in-store merchandise on orders of 150 DH or more.",
    pointsCost: 60,
    discountCentimes: 3000,
    minEligibleSpendCentimes: 15000,
    eligibleScopes: ["merch"],
    isActive: true,
    isDraft: true,
    sortOrder: 30,
  },
];

export function assertNonNegativeInt(
  value: number,
  fieldName = "value",
): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(
      `${fieldName} must be a non-negative safe integer, received ${String(value)}`,
    );
  }
  return value === 0 ? 0 : value;
}

export function assertPositiveInt(value: number, fieldName = "value"): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(
      `${fieldName} must be a positive safe integer, received ${String(value)}`,
    );
  }
  return value;
}

function assertValidRule(rule: LoyaltyRuleConfig): void {
  assertPositiveInt(rule.versionNumber, "rule.versionNumber");
  assertPositiveInt(rule.spendStepCentimes, "rule.spendStepCentimes");
  assertPositiveInt(rule.pointsPerStep, "rule.pointsPerStep");
  if (rule.maxRewardsPerSale !== 1) {
    throw new RangeError(
      `rule.maxRewardsPerSale must be 1, received ${String(rule.maxRewardsPerSale)}`,
    );
  }
  if (rule.allowStacking !== false) {
    throw new RangeError(
      `rule.allowStacking must be false, received ${String(rule.allowStacking)}`,
    );
  }
}

export function mapLoyaltyRuleRow(
  row: Tables<"loyalty_rule_versions">,
): LoyaltyRuleConfig {
  return loyaltyRuleConfigSchema.parse({
    id: row.id,
    versionNumber: row.version_number,
    status: row.status,
    spendStepCentimes: row.spend_step_centimes,
    pointsPerStep: row.points_per_step,
    carryRemainder: row.carry_remainder,
    maxRewardsPerSale: row.max_rewards_per_sale,
    allowStacking: row.allow_stacking,
    pointsExpiryMonths: row.points_expiry_months,
  });
}

export function mapRewardRow(row: Tables<"rewards">): RewardConfig {
  return rewardConfigSchema.parse({
    id: row.id,
    code: row.code,
    titleFr: row.title_fr,
    titleEn: row.title_en,
    descriptionFr: row.description_fr,
    descriptionEn: row.description_en,
    pointsCost: row.points_cost,
    discountCentimes: row.discount_centimes,
    minEligibleSpendCentimes: row.min_eligible_spend_centimes,
    eligibleScopes: row.eligible_scopes,
    isActive: row.is_active,
    isDraft: row.is_draft,
    sortOrder: row.sort_order,
  });
}

/**
 * Mirrors `public.record_verified_sale` earn & debt-offset math in integer centimes.
 */
export function calculatePointsEarn(
  input: PointsEarnInput,
): PointsEarnResult {
  const eligibleNetSpendCentimes = assertNonNegativeInt(
    input.eligibleNetSpendCentimes,
    "eligibleNetSpendCentimes",
  );
  const carryBeforeCentimes = assertNonNegativeInt(
    input.carryBeforeCentimes,
    "carryBeforeCentimes",
  );
  const negativeDebtPoints = assertNonNegativeInt(
    input.negativeDebtPoints ?? 0,
    "negativeDebtPoints",
  );
  assertValidRule(input.rule);

  const poolCentimes = carryBeforeCentimes + eligibleNetSpendCentimes;
  const rawPointsEarned =
    Math.floor(poolCentimes / input.rule.spendStepCentimes) *
    input.rule.pointsPerStep;
  const carryAfterCentimes = input.rule.carryRemainder
    ? poolCentimes % input.rule.spendStepCentimes
    : 0;

  const debtOffset = Math.min(negativeDebtPoints, rawPointsEarned);
  const pointsCredited = rawPointsEarned - debtOffset;

  return {
    rawPointsEarned,
    debtOffset,
    pointsCredited,
    carryBeforeCentimes,
    carryAfterCentimes,
    poolCentimes,
  };
}

/**
 * Computes eligible order subtotal for a reward's scope without double-counting
 * café (`drink` + `food`) spend, mirroring `public.record_verified_sale`.
 */
export function computeEligibleScopeSubtotal(
  input: EligibleScopeSubtotalInput,
): number {
  const eligibleCafeCentimes = assertNonNegativeInt(
    input.eligibleCafeCentimes,
    "eligibleCafeCentimes",
  );
  const eligibleMerchCentimes = assertNonNegativeInt(
    input.eligibleMerchCentimes,
    "eligibleMerchCentimes",
  );

  let subtotal = 0;
  const hasCafeScope =
    input.eligibleScopes.includes("drink") ||
    input.eligibleScopes.includes("food");
  const hasMerchScope = input.eligibleScopes.includes("merch");

  if (hasCafeScope) {
    subtotal += eligibleCafeCentimes;
  }
  if (hasMerchScope) {
    subtotal += eligibleMerchCentimes;
  }

  return subtotal;
}

/**
 * Evaluates all server-side redemption guardrails before hold creation or checkout.
 */
export function evaluateRewardEligibility(
  input: RewardEligibilityInput,
): RewardEligibilityResult {
  const { reward, rule } = input;
  const pointsAvailable = assertNonNegativeInt(
    input.pointsAvailable,
    "pointsAvailable",
  );
  const eligibleCafeCentimes = assertNonNegativeInt(
    input.eligibleCafeCentimes,
    "eligibleCafeCentimes",
  );
  const eligibleMerchCentimes = assertNonNegativeInt(
    input.eligibleMerchCentimes,
    "eligibleMerchCentimes",
  );
  const activeHoldCount = assertNonNegativeInt(
    input.activeHoldCount ?? 0,
    "activeHoldCount",
  );
  assertPositiveInt(reward.pointsCost, "reward.pointsCost");
  assertPositiveInt(reward.discountCentimes, "reward.discountCentimes");
  assertNonNegativeInt(
    reward.minEligibleSpendCentimes,
    "reward.minEligibleSpendCentimes",
  );
  assertValidRule(rule);

  const eligibleSubtotalCentimes = computeEligibleScopeSubtotal({
    eligibleCafeCentimes,
    eligibleMerchCentimes,
    eligibleScopes: reward.eligibleScopes,
  });

  const shortfallCentimes = Math.max(
    0,
    reward.minEligibleSpendCentimes - eligibleSubtotalCentimes,
  );
  const pointsShortfall = Math.max(0, reward.pointsCost - pointsAvailable);
  const maxDiscountApplicableCentimes = Math.min(
    reward.discountCentimes,
    eligibleSubtotalCentimes,
  );

  const reasons: RewardIneligibilityReason[] = [];

  if (!reward.isActive) {
    reasons.push("reward_inactive");
  }
  if (activeHoldCount >= rule.maxRewardsPerSale) {
    reasons.push("active_hold_exists");
  }
  if (pointsAvailable < reward.pointsCost) {
    reasons.push("insufficient_points");
  }
  if (eligibleSubtotalCentimes === 0) {
    reasons.push("ineligible_category");
  }
  if (eligibleSubtotalCentimes < reward.minEligibleSpendCentimes) {
    reasons.push("below_minimum_spend");
  }
  if (
    eligibleSubtotalCentimes > 0 &&
    reward.discountCentimes > eligibleSubtotalCentimes
  ) {
    reasons.push("discount_exceeds_subtotal");
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    eligibleSubtotalCentimes,
    shortfallCentimes,
    pointsShortfall,
    maxDiscountApplicableCentimes,
  };
}

/**
 * Simulates a full verified sale checkout (optional single reward redemption + net earn).
 * Rejects zero/non-positive gross sales or ineligible rewards.
 */
export function simulateCheckoutLoyalty(
  input: CheckoutSimulationInput,
): CheckoutSimulationResult {
  const eligibleCafeCentimes = assertNonNegativeInt(
    input.eligibleCafeCentimes,
    "eligibleCafeCentimes",
  );
  const eligibleMerchCentimes = assertNonNegativeInt(
    input.eligibleMerchCentimes,
    "eligibleMerchCentimes",
  );
  const nonEligibleCentimes = assertNonNegativeInt(
    input.nonEligibleCentimes ?? 0,
    "nonEligibleCentimes",
  );
  const carryBeforeCentimes = assertNonNegativeInt(
    input.carryBeforeCentimes,
    "carryBeforeCentimes",
  );
  const pointsAvailable = assertNonNegativeInt(
    input.pointsAvailable,
    "pointsAvailable",
  );
  const negativeDebtPoints = assertNonNegativeInt(
    input.negativeDebtPoints ?? 0,
    "negativeDebtPoints",
  );
  const activeHoldCount = assertNonNegativeInt(
    input.activeHoldCount ?? 0,
    "activeHoldCount",
  );
  assertValidRule(input.rule);

  const grossCentimes =
    eligibleCafeCentimes + eligibleMerchCentimes + nonEligibleCentimes;
  if (grossCentimes <= 0) {
    throw new RangeError(
      `Gross sale amount must be greater than zero, received ${grossCentimes}`,
    );
  }

  let discountCentimes = 0;
  let pointsRedeemed = 0;
  let rewardEligibility: RewardEligibilityResult | null = null;

  if (input.reward) {
    rewardEligibility = evaluateRewardEligibility({
      reward: input.reward,
      pointsAvailable,
      eligibleCafeCentimes,
      eligibleMerchCentimes,
      activeHoldCount,
      rule: input.rule,
    });

    if (!rewardEligibility.eligible) {
      throw new Error(
        `Reward ${input.reward.code} is not eligible: ${rewardEligibility.reasons.join(", ")}`,
      );
    }

    discountCentimes = input.reward.discountCentimes;
    pointsRedeemed = input.reward.pointsCost;
  }

  const netPaidCentimes = grossCentimes - discountCentimes;
  const eligibleNetSpendCentimes =
    eligibleCafeCentimes + eligibleMerchCentimes - discountCentimes;

  const earn = calculatePointsEarn({
    eligibleNetSpendCentimes,
    carryBeforeCentimes,
    negativeDebtPoints,
    rule: input.rule,
  });

  return {
    grossCentimes,
    discountCentimes,
    netPaidCentimes,
    eligibleNetSpendCentimes,
    pointsRedeemed,
    earn,
    rewardEligibility,
  };
}

/**
 * Mirrors `public.process_sale_refund` partial/full reversal math,
 * recomputing points on remaining eligible spend and protecting against negative balance.
 */
export function calculateRefundReversal(
  input: RefundReversalInput,
): RefundReversalResult {
  const saleEligibleNetSpendCentimes = assertNonNegativeInt(
    input.saleEligibleNetSpendCentimes,
    "saleEligibleNetSpendCentimes",
  );
  const salePointsEarned = assertNonNegativeInt(
    input.salePointsEarned,
    "salePointsEarned",
  );
  const saleCarryBeforeCentimes = assertNonNegativeInt(
    input.saleCarryBeforeCentimes,
    "saleCarryBeforeCentimes",
  );
  const saleNetPaidCentimes = assertNonNegativeInt(
    input.saleNetPaidCentimes,
    "saleNetPaidCentimes",
  );
  const previouslyRefundedCentimes = assertNonNegativeInt(
    input.previouslyRefundedCentimes ?? 0,
    "previouslyRefundedCentimes",
  );
  const previouslyReversedPoints = assertNonNegativeInt(
    input.previouslyReversedPoints ?? 0,
    "previouslyReversedPoints",
  );
  const refundCentimes = assertPositiveInt(
    input.refundCentimes,
    "refundCentimes",
  );
  const pointsAvailable = assertNonNegativeInt(
    input.pointsAvailable,
    "pointsAvailable",
  );
  assertValidRule(input.rule);

  if (saleEligibleNetSpendCentimes > saleNetPaidCentimes) {
    throw new RangeError(
      `saleEligibleNetSpendCentimes (${saleEligibleNetSpendCentimes}) cannot exceed saleNetPaidCentimes (${saleNetPaidCentimes})`,
    );
  }

  const totalRefundedCentimes = previouslyRefundedCentimes + refundCentimes;
  if (totalRefundedCentimes > saleNetPaidCentimes) {
    throw new RangeError(
      `Total refunded (${totalRefundedCentimes} centimes) cannot exceed sale net paid (${saleNetPaidCentimes} centimes)`,
    );
  }

  const remainingEligibleCentimes = Math.max(
    0,
    saleEligibleNetSpendCentimes - totalRefundedCentimes,
  );
  const recomputedPool = saleCarryBeforeCentimes + remainingEligibleCentimes;
  const recomputedEarned = Math.min(
    salePointsEarned,
    Math.floor(recomputedPool / input.rule.spendStepCentimes) *
      input.rule.pointsPerStep,
  );
  const newCarryCentimes = input.rule.carryRemainder
    ? recomputedPool % input.rule.spendStepCentimes
    : 0;

  const targetTotalReversed = Math.max(0, salePointsEarned - recomputedEarned);
  const pointsToReverse = Math.max(
    0,
    targetTotalReversed - previouslyReversedPoints,
  );

  const deductAvailable = Math.min(pointsAvailable, pointsToReverse);
  const debtAdded = pointsToReverse - deductAvailable;
  const balanceAfter = pointsAvailable - deductAvailable;

  return {
    totalRefundedCentimes,
    remainingEligibleCentimes,
    recomputedEarned,
    newCarryCentimes,
    pointsToReverse,
    deductAvailable,
    debtAdded,
    balanceAfter,
  };
}
