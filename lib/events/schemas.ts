import { z } from "zod";

export const reserveEventSpotInputSchema = z.object({
  eventId: z.number().int().positive(),
  idempotencyKey: z
    .string()
    .trim()
    .min(4, "Idempotency key must be at least 4 characters")
    .max(120, "Idempotency key must be at most 120 characters"),
});

export type ReserveEventSpotInput = z.infer<typeof reserveEventSpotInputSchema>;

export const cancelEventReservationInputSchema = z.object({
  reservationId: z.number().int().positive(),
});

export type CancelEventReservationInput = z.infer<
  typeof cancelEventReservationInputSchema
>;

export const checkInEventTicketInputSchema = z.object({
  tokenOrCode: z
    .string()
    .trim()
    .min(4, "Ticket token or code must be at least 4 characters")
    .max(120, "Ticket token or code must be at most 120 characters"),
  storeId: z.number().int().positive(),
});

export type CheckInEventTicketInput = z.infer<
  typeof checkInEventTicketInputSchema
>;
