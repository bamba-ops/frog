import { describe, expect, it } from "vitest";
import {
  profileUpdateSchema,
  registerSchema,
  sanitizeRedirectPath,
} from "@/lib/auth/schemas";
import {
  formatMoroccanNationalInput,
  normalizeMoroccanPhone,
} from "@/lib/phone-ma";

describe("Auth & Profile Zod schemas + Moroccan phone validation", () => {
  it("validates a complete member registration with CNDP consent and Moroccan mobile", () => {
    const result = registerSchema.safeParse({
      fullName: "Alex Demo",
      email: "alex@demo.ma",
      password: "strong-password-123",
      phone: "6 12 34 56 78",
      acceptTerms: true,
      marketingEmail: false,
    });
    expect(result.success).toBe(true);
  });

  it("auto-formats and normalizes Moroccan numbers to E.164 +212", () => {
    expect(formatMoroccanNationalInput("0612345678")).toBe("6 12 34 56 78");
    expect(formatMoroccanNationalInput("+212700112233")).toBe("7 00 11 22 33");
    expect(normalizeMoroccanPhone("06 12 34 56 78")).toBe("+212612345678");
    expect(normalizeMoroccanPhone("")).toBeNull();
  });

  it("rejects Moroccan phone numbers that exceed 9 national digits or use invalid prefix", () => {
    const tooLong = registerSchema.safeParse({
      fullName: "Alex Demo",
      email: "alex@demo.ma",
      password: "strong-password-123",
      phone: "6 12 34 56 78 9",
      acceptTerms: true,
      marketingEmail: false,
    });
    expect(tooLong.success).toBe(false);

    const invalidPrefix = profileUpdateSchema.safeParse({
      phone: "9 12 34 56 78",
      preferredLocale: "fr",
    });
    expect(invalidPrefix.success).toBe(false);
  });

  it("rejects registration when mandatory terms consent is unchecked", () => {
    const result = registerSchema.safeParse({
      fullName: "Alex Demo",
      email: "alex@demo.ma",
      password: "strong-password-123",
      acceptTerms: false,
      marketingEmail: false,
    });
    expect(result.success).toBe(false);
  });

  it("validates profile update payloads with empty optional phone and strips fullName", () => {
    const parsed = profileUpdateSchema.safeParse({
      fullName: "Attempted Rename",
      phone: "",
      preferredLocale: "fr",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect("fullName" in parsed.data).toBe(false);
    }
  });

  it("sanitizes redirect paths to prevent open redirects", () => {
    expect(sanitizeRedirectPath("/club/card")).toBe("/club/card");
    expect(sanitizeRedirectPath("https://evil.example")).toBe("/club");
    expect(sanitizeRedirectPath("//evil.example")).toBe("/club");
    expect(sanitizeRedirectPath(null)).toBe("/club");
  });
});
