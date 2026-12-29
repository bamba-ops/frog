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

const SCHEME_PREFIX_REGEX = /^\/?[a-zA-Z][a-zA-Z0-9+.-]*:/;

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/**
 * Prevents open-redirect vulnerabilities in OAuth/login callbacks.
 */
export function sanitizeRedirectPath(
  rawNext: string | null | undefined,
  fallback = "/club",
): string {
  if (!rawNext || hasControlChars(rawNext)) {
    return fallback;
  }

  const trimmed = rawNext.trim();
  if (
    !trimmed ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\\")
  ) {
    return fallback;
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return fallback;
  }

  if (
    hasControlChars(decoded) ||
    decoded.startsWith("//") ||
    decoded.startsWith("/\\") ||
    decoded.includes("\\")
  ) {
    return fallback;
  }

  const decodedPath = decoded.split(/[?#]/)[0] ?? "";
  if (
    SCHEME_PREFIX_REGEX.test(decoded) ||
    SCHEME_PREFIX_REGEX.test(decodedPath)
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, "https://frog.local");
    if (parsed.origin !== "https://frog.local") {
      return fallback;
    }

    const normalized = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (
      !normalized.startsWith("/") ||
      normalized.startsWith("//") ||
      normalized.startsWith("/\\") ||
      normalized.includes("\\")
    ) {
      return fallback;
    }

    return normalized;
  } catch {
    return fallback;
  }
}
