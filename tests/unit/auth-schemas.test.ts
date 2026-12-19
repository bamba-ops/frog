import { describe, expect, it } from "vitest";
import {
  profileUpdateSchema,
  registerSchema,
  sanitizeRedirectPath,
} from "@/lib/auth/schemas";

describe("Auth & Profile Zod schemas", () => {
  it("validates a complete member registration with CNDP consent", () => {
    const result = registerSchema.safeParse({
      fullName: "Alex Demo",
      email: "alex@demo.ma",
      password: "strong-password-123",
      phone: "+212 6 00 00 00 00",
      acceptTerms: true,
      marketingEmail: false,
    });
    expect(result.success).toBe(true);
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

  it("validates profile update payloads", () => {
    expect(
      profileUpdateSchema.safeParse({
        fullName: "Alex Demo",
        phone: "",
        preferredLocale: "fr",
      }).success,
    ).toBe(true);
  });

  it("sanitizes redirect paths to prevent open redirects", () => {
    expect(sanitizeRedirectPath("/club/card")).toBe("/club/card");
    expect(sanitizeRedirectPath("https://evil.example")).toBe("/club");
    expect(sanitizeRedirectPath("//evil.example")).toBe("/club");
    expect(sanitizeRedirectPath(null)).toBe("/club");
  });
});
