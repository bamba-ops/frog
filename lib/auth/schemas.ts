import { z } from "zod";
import { validateMoroccanPhone } from "@/lib/phone-ma";

const optionalMoroccanPhoneSchema = z
  .string()
  .trim()
  .optional()
  .superRefine((val, ctx) => {
    const check = validateMoroccanPhone(val);
    if (!check.valid) {
      ctx.addIssue({
        code: "custom",
        message: check.message,
      });
    }
  });

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(120, "Full name is too long"),
  email: z.string().trim().email("Please enter a valid email address"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password is too long"),
  phone: optionalMoroccanPhoneSchema,
  acceptTerms: z.literal(true, {
    error: "You must accept the Privacy Policy and Terms",
  }),
  marketingEmail: z.boolean().default(false),
});

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const profileUpdateSchema = z.object({
  phone: optionalMoroccanPhoneSchema,
  preferredLocale: z.enum(["fr", "en"]),
});

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

/**
 * Prevents open-redirect vulnerabilities in OAuth/login callbacks.
 */
export function sanitizeRedirectPath(
  rawNext: string | null | undefined,
  fallback = "/club",
): string {
  if (!rawNext) return fallback;
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  return trimmed;
}
