import { z } from "zod";

export const STOCK_MOVEMENT_TYPES = [
  "initial_seed",
  "restock",
  "sale",
  "refund_return",
  "adjustment",
] as const;

export const stockMovementTypeSchema = z.enum(STOCK_MOVEMENT_TYPES);

export type StockMovementType = z.infer<typeof stockMovementTypeSchema>;

export const adjustVariantStockInputSchema = z.object({
  variantId: z.number().int().positive(),
  movementType: stockMovementTypeSchema,
  quantityDelta: z
    .number()
    .int()
    .refine((value) => value !== 0, {
      message: "Stock quantity delta cannot be zero",
    }),
  reason: z
    .string()
    .trim()
    .min(3, "Reason must be at least 3 characters")
    .max(240, "Reason must be at most 240 characters"),
  idempotencyKey: z
    .string()
    .trim()
    .min(4, "Idempotency key must be at least 4 characters")
    .max(120, "Idempotency key must be at most 120 characters"),
  saleId: z.number().int().positive().nullable().optional(),
});

export type AdjustVariantStockInput = z.input<
  typeof adjustVariantStockInputSchema
>;
