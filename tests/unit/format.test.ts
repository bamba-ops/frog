import { describe, expect, it } from "vitest";
import {
  CASA_TIMEZONE,
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
  getLocaleDirection,
} from "@/lib/format";

describe("MAD currency & Africa/Casablanca formatting", () => {
  it("formats whole and fractional centimes accurately", () => {
    expect(formatMad(4500, { locale: "fr" })).toBe("45 DH");
    expect(formatMad(4550, { locale: "fr" })).toBe("45,50 DH");
    expect(formatMad(4550, { locale: "en" })).toBe("45.50 DH");
    expect(formatMad(0)).toBe("0 DH");
  });

  it("rejects non-integer centimes", () => {
    expect(() => formatMad(45.5)).toThrow(RangeError);
  });

  it("formats dates and times in Africa/Casablanca timezone", () => {
    // Historical GMT (UTC+0) date in Africa/Casablanca — consistent across tzdata versions
    expect(formatCasablancaTime("2024-03-20T10:00:00Z", "fr")).toBe("10:00");

    // Delegates to IANA Africa/Casablanca (GMT / UTC+0 on updated tzdata) without assuming host TZ
    const sampleUtc = "2027-01-16T10:00:00Z";
    const expectedFromTzdata = new Intl.DateTimeFormat("fr-MA", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: CASA_TIMEZONE,
    }).format(new Date(sampleUtc));

    expect(formatCasablancaTime(sampleUtc, "fr")).toBe(expectedFromTzdata);
    expect(formatCasablancaDate(sampleUtc, "en")).toContain("2027");
  });

  it("returns RTL direction for Arabic and LTR for French/English", () => {
    expect(getLocaleDirection("fr")).toBe("ltr");
    expect(getLocaleDirection("en")).toBe("ltr");
    expect(getLocaleDirection("ar")).toBe("rtl");
  });
});
