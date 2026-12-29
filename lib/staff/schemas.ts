import { z } from "zod";

export const staffLookupInputSchema = z.object({
  query: z
    .string()
    .trim()
    .min(3, "Query must be at least 3 characters")
    .max(120, "Query must be at most 120 characters"),
  storeId: z.number().int().positive(),
});

export type StaffLookupInput = z.infer<typeof staffLookupInputSchema>;

export const counterSaleInputSchema = z
  .object({
    storeId: z.number().int().positive(),
    membershipId: z.number().int().positive(),
    externalReceiptId: z
      .string()
      .trim()
      .min(1, "Receipt ID is required")
      .max(120, "Receipt ID must be at most 120 characters"),
    eligibleCafeCentimes: z.number().int().nonnegative(),
    eligibleMerchCentimes: z.number().int().nonnegative().default(0),
    nonEligibleCentimes: z.number().int().nonnegative().default(0),
    redemptionHoldId: z.number().int().positive().nullable().optional(),
    idempotencyKey: z
      .string()
      .trim()
      .min(4, "Idempotency key must be at least 4 characters")
      .max(120, "Idempotency key must be at most 120 characters"),
  })
  .refine(
    (data) =>
      data.eligibleCafeCentimes +
        data.eligibleMerchCentimes +
        data.nonEligibleCentimes >
      0,
    {
      message: "Gross sale amount must be greater than zero",
      path: ["eligibleCafeCentimes"],
    },
  );

export type CounterSaleInput = z.input<typeof counterSaleInputSchema>;

export const reconcileManualSaleInputSchema = z.object({
  saleId: z.number().int().positive(),
  note: z
    .string()
    .trim()
    .max(240, "Reconciliation note must be at most 240 characters")
    .nullable()
    .optional(),
});

export type ReconcileManualSaleInput = z.input<
  typeof reconcileManualSaleInputSchema
>;

const MAD_INPUT_PATTERN = /^\d+(?:[.,]\d{1,2})?$/;

/**
 * Pure integer converter from a Moroccan Dirham text input (e.g. "45", "45.5", "45,50", "0")
 * into integer centimes without floating-point rounding drift.
 * Returns `null` for negative numbers, >2 decimal digits, NaN, or invalid characters.
 */
export function parseMadInputToCentimes(raw: string): number | null {
  const trimmed = raw.trim();
  if (!MAD_INPUT_PATTERN.test(trimmed)) {
    return null;
  }

  const [wholeRaw, fracRaw = ""] = trimmed.split(/[.,]/);
  const whole = Number.parseInt(wholeRaw, 10);
  const frac = Number.parseInt(fracRaw.padEnd(2, "0"), 10);

  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(frac)) {
    return null;
  }

  const centimes = whole * 100 + frac;
  if (!Number.isSafeInteger(centimes) || centimes < 0) {
    return null;
  }

  return centimes;
}
