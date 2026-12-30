import { z } from "zod";
import { validateMoroccanPhone } from "@/lib/phone-ma";

export const ADMIN_STAFF_ROLES = ["barista", "manager", "admin"] as const;
export type AdminStaffRole = (typeof ADMIN_STAFF_ROLES)[number];

export const adminStaffRoleSchema = z.enum(ADMIN_STAFF_ROLES);

export const adminSetStaffRoleInputSchema = z.object({
  userId: z.string().trim().uuid("A valid user UUID is required"),
  storeId: z.number().int().positive().nullable().optional(),
  role: adminStaffRoleSchema,
  isActive: z.boolean(),
  reason: z
    .string()
    .trim()
    .min(3, "Audit reason must be at least 3 characters")
    .max(240, "Audit reason must be at most 240 characters"),
});

export type AdminSetStaffRoleInput = z.input<
  typeof adminSetStaffRoleInputSchema
>;

export const adminExportCndpInputSchema = z.object({
  userId: z.string().trim().uuid("A valid user UUID is required"),
  reason: z
    .string()
    .trim()
    .min(3, "CNDP export reason must be at least 3 characters")
    .max(240, "CNDP export reason must be at most 240 characters"),
});

export type AdminExportCndpInput = z.input<typeof adminExportCndpInputSchema>;

export const adminMemberLedgerInputSchema = z.object({
  membershipId: z.number().int().positive("A valid membership ID is required"),
});

export type AdminMemberLedgerInput = z.input<
  typeof adminMemberLedgerInputSchema
>;

export const ADMIN_EVENT_STATUSES = [
  "draft",
  "published",
  "cancelled",
  "completed",
] as const;
export type AdminEventStatus = (typeof ADMIN_EVENT_STATUSES)[number];

export const adminEventStatusSchema = z.enum(ADMIN_EVENT_STATUSES);

export const eventImagePathSchema = z
  .string()
  .trim()
  .max(500, "Event image path must be at most 500 characters")
  .transform((val) => (val === "" ? null : val))
  .refine(
    (val) => {
      if (val === null) return true;
      if (val.startsWith("/")) {
        return !val.startsWith("//") && !val.includes("..");
      }
      return val.startsWith("https://");
    },
    {
      message:
        "Event image path must be a safe relative path or an HTTPS URL",
    },
  )
  .nullable()
  .optional()
  .transform((val) => val ?? null);

export const adminUpsertEventInputSchema = z
  .object({
    id: z.number().int().positive().nullable().optional(),
    storeId: z.number().int().positive(),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2)
      .max(120)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    titleFr: z.string().trim().min(2).max(160),
    titleEn: z.string().trim().min(2).max(160),
    descriptionFr: z.string().trim().min(3).max(2000),
    descriptionEn: z.string().trim().min(3).max(2000),
    startsAt: z.string().datetime({ offset: true }),
    endsAt: z.string().datetime({ offset: true }),
    capacity: z.number().int().min(1).max(500),
    priceCentimes: z.number().int().min(0).max(10_000_000),
    status: adminEventStatusSchema.default("draft"),
    reason: z.string().trim().max(240).optional(),
    imagePath: eventImagePathSchema,
  })
  .refine((d) => Date.parse(d.endsAt) > Date.parse(d.startsAt), {
    message: "End time must be after start time",
    path: ["endsAt"],
  });

export type AdminUpsertEventInput = z.input<typeof adminUpsertEventInputSchema>;

export const adminCreateStaffUserInputSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(120, "Full name must be at most 120 characters"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("A valid email address is required")
    .max(160, "Email must be at most 160 characters"),
  phone: z
    .string()
    .trim()
    .optional()
    .superRefine((val, ctx) => {
      if (val && val.length > 0) {
        const result = validateMoroccanPhone(val);
        if (!result.valid) {
          ctx.addIssue({
            code: "custom",
            message: result.message,
          });
        }
      }
    }),
  temporaryPassword: z
    .string()
    .min(8, "Temporary password must be at least 8 characters")
    .max(128, "Temporary password must be at most 128 characters"),
  role: adminStaffRoleSchema,
  storeId: z.number().int().positive().nullable().optional(),
  reason: z
    .string()
    .trim()
    .min(3, "Audit reason must be at least 3 characters")
    .max(240, "Audit reason must be at most 240 characters"),
});

export type AdminCreateStaffUserInput = z.input<
  typeof adminCreateStaffUserInputSchema
>;
