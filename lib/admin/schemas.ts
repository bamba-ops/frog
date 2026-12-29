import { z } from "zod";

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
