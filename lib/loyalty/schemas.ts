import { z } from "zod";

export const loyaltyScopeSchema = z.enum(["drink", "food", "merch"]);

export type LoyaltyScope = z.infer<typeof loyaltyScopeSchema>;

export const loyaltyRuleStatusSchema = z.enum(["draft", "active", "archived"]);

export type LoyaltyRuleStatus = z.infer<typeof loyaltyRuleStatusSchema>;

/**
 * Configurable loyalty rule schema matching `public.loyalty_rule_versions`.
 * Stacking is strictly prohibited (`maxRewardsPerSale: 1`, `allowStacking: false`).
 */
export const loyaltyRuleConfigSchema = z.object({
  id: z.number().int().positive().optional(),
  versionNumber: z.number().int().min(1),
  status: loyaltyRuleStatusSchema,
  spendStepCentimes: z.number().int().positive(),
  pointsPerStep: z.number().int().positive(),
  carryRemainder: z.boolean(),
  maxRewardsPerSale: z.literal(1),
  allowStacking: z.literal(false),
  pointsExpiryMonths: z.number().int().positive().nullable(),
});

export type LoyaltyRuleConfig = z.infer<typeof loyaltyRuleConfigSchema>;

/**
 * Configurable reward tier schema matching `public.rewards`.
 * All monetary amounts are integer MAD centimes.
 */
export const rewardConfigSchema = z.object({
  id: z.number().int().positive(),
  code: z.string().trim().min(2).max(60),
  titleFr: z.string().trim().min(1),
  titleEn: z.string().trim().min(1),
  descriptionFr: z.string().nullable().optional(),
  descriptionEn: z.string().nullable().optional(),
  pointsCost: z.number().int().positive(),
  discountCentimes: z.number().int().positive(),
  minEligibleSpendCentimes: z.number().int().nonnegative(),
  eligibleScopes: z.array(loyaltyScopeSchema).min(1),
  isActive: z.boolean(),
  isDraft: z.boolean(),
  sortOrder: z.number().int().optional(),
});

export type RewardConfig = z.infer<typeof rewardConfigSchema>;

export const reserveRewardHoldInputSchema = z.object({
  rewardId: z.number().int().positive(),
  idempotencyKey: z
    .string()
    .trim()
    .min(4, "Idempotency key must be at least 4 characters")
    .max(120, "Idempotency key must be at most 120 characters"),
});

export type ReserveRewardHoldInput = z.infer<typeof reserveRewardHoldInputSchema>;

export const releaseRewardHoldInputSchema = z.object({
  holdId: z.number().int().positive(),
});

export type ReleaseRewardHoldInput = z.infer<typeof releaseRewardHoldInputSchema>;
