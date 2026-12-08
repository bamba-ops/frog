import { describe, expect, it } from "vitest";
import {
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
    const sampleUtc = "2027-01-16T10:00:00Z";
    expect(formatCasablancaTime(sampleUtc, "fr")).toBe("11:00");
    expect(formatCasablancaDate(sampleUtc, "en")).toContain("2027");
  });

  it("returns RTL direction for Arabic and LTR for French/English", () => {
    expect(getLocaleDirection("fr")).toBe("ltr");
    expect(getLocaleDirection("en")).toBe("ltr");
    expect(getLocaleDirection("ar")).toBe("rtl");
  });
});
