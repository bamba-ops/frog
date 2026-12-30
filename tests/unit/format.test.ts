import { describe, expect, it } from "vitest";
import {
  CASA_TIMEZONE,
  casablancaDatetimeLocalToIso,
  formatCasablancaDate,
  formatCasablancaTime,
  formatMad,
  getLocaleDirection,
  isoToCasablancaDatetimeLocal,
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

describe("Africa/Casablanca datetime-local <-> UTC ISO conversion", () => {
  it("converts non-Ramadan (UTC+1) wall-clock timestamps accurately", () => {
    // Outside Ramadan in Africa/Casablanca -> UTC+1
    expect(casablancaDatetimeLocalToIso("2024-01-15T10:00")).toBe(
      "2024-01-15T09:00:00.000Z",
    );
    expect(isoToCasablancaDatetimeLocal("2024-01-15T09:00:00.000Z")).toBe(
      "2024-01-15T10:00",
    );

    const jan2027Iso = casablancaDatetimeLocalToIso("2027-01-15T10:00");
    expect(jan2027Iso).toBe("2027-01-15T09:00:00.000Z");
    expect(isoToCasablancaDatetimeLocal(jan2027Iso!)).toBe("2027-01-15T10:00");
  });

  it("handles Ramadan (UTC+0) dynamically according to IANA Africa/Casablanca", () => {
    // Historical Ramadan 2024 (UTC+0 in Africa/Casablanca across all tzdata versions)
    expect(casablancaDatetimeLocalToIso("2024-03-20T10:00")).toBe(
      "2024-03-20T10:00:00.000Z",
    );
    expect(isoToCasablancaDatetimeLocal("2024-03-20T10:00:00.000Z")).toBe(
      "2024-03-20T10:00",
    );

    // Dynamic verification for Ramadan 2026 & 2027 against runtime Intl IANA tzdata
    for (const wallClock of ["2026-03-01T10:00", "2027-02-15T10:00"] as const) {
      const iso = casablancaDatetimeLocalToIso(wallClock);
      expect(iso).not.toBeNull();
      expect(isoToCasablancaDatetimeLocal(iso!)).toBe(wallClock);
      const formattedInCasa = new Intl.DateTimeFormat("en-CA", {
        timeZone: CASA_TIMEZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(new Date(iso!));
      expect(formattedInCasa).toContain(wallClock.slice(0, 10));
      expect(formattedInCasa).toContain(wallClock.slice(11, 16));
    }
  });

  it("round-trips isoToCasablancaDatetimeLocal <-> casablancaDatetimeLocalToIso exactly", () => {
    const samples = [
      "2027-01-15T10:00",
      "2027-06-21T18:30",
      "2026-03-01T00:05",
      "2026-12-31T23:59",
    ];
    for (const sample of samples) {
      const iso = casablancaDatetimeLocalToIso(sample);
      expect(iso).not.toBeNull();
      expect(isoToCasablancaDatetimeLocal(iso!)).toBe(sample);
    }
  });

  it("rejects malformed or impossible calendar dates", () => {
    expect(casablancaDatetimeLocalToIso("")).toBeNull();
    expect(casablancaDatetimeLocalToIso("invalid")).toBeNull();
    expect(casablancaDatetimeLocalToIso("2027-02-31T10:00")).toBeNull();
    expect(casablancaDatetimeLocalToIso("2027-04-31T10:00")).toBeNull();
    expect(casablancaDatetimeLocalToIso("2027-01-15T25:00")).toBeNull();
    expect(casablancaDatetimeLocalToIso("2027-01-15T10:60")).toBeNull();
    expect(casablancaDatetimeLocalToIso("2027-13-01T10:00")).toBeNull();
    expect(casablancaDatetimeLocalToIso("2027-01-15T10:00:00")).toBeNull();

    expect(isoToCasablancaDatetimeLocal("")).toBe("");
    expect(isoToCasablancaDatetimeLocal("not-a-date")).toBe("");
  });
});
