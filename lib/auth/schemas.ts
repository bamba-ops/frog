import { z } from "zod";

export const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(120, "Full name is too long"),
  email: z.string().trim().email("Please enter a valid email address"),
  password: z
    .string()
    .min(8, "Passcode must be at least 8 characters")
    .max(128, "Passcode is too long"),
  phone: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || (val.length >= 8 && val.length <= 24),
      "Phone number must be between 8 and 24 characters",
    ),
  acceptTerms: z.literal(true, {
    error: "You must accept the Privacy Policy and Terms",
  }),
  marketingEmail: z.boolean().default(false),
});

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  password: z.string().min(1, "Passcode is required"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const profileUpdateSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(120, "Full name is too long"),
  phone: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || (val.length >= 8 && val.length <= 24),
      "Phone number must be between 8 and 24 characters",
    ),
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
