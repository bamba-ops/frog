import { describe, expect, it } from "vitest";
import {
  extractMoroccanNationalDigits,
  formatMoroccanNationalInput,
  normalizeMoroccanPhone,
  validateMoroccanPhone,
} from "@/lib/phone-ma";

describe("extractMoroccanNationalDigits", () => {
  it("returns empty string for empty, whitespace, or non-digit inputs", () => {
    expect(extractMoroccanNationalDigits("")).toBe("");
    expect(extractMoroccanNationalDigits("   \t\n ")).toBe("");
    expect(extractMoroccanNationalDigits("+-() abc")).toBe("");
    expect(extractMoroccanNationalDigits("0")).toBe("");
    expect(extractMoroccanNationalDigits("00212")).toBe("");
  });

  it("strips leading 0 for local 06, 07, and 05 numbers", () => {
    expect(extractMoroccanNationalDigits("0600000000")).toBe("600000000");
    expect(extractMoroccanNationalDigits("0700112233")).toBe("700112233");
    expect(extractMoroccanNationalDigits("0522000000")).toBe("522000000");
  });

  it("strips +212 and 00212 international prefixes", () => {
    expect(extractMoroccanNationalDigits("+212 6 12 34 56 78")).toBe("612345678");
    expect(extractMoroccanNationalDigits("00212 5 22 00 00 00")).toBe("522000000");
  });

  it("strips 212 prefix only when total digit count exceeds 9", () => {
    expect(extractMoroccanNationalDigits("212700112233")).toBe("700112233");
    expect(extractMoroccanNationalDigits("2126123456")).toBe("6123456");
    expect(extractMoroccanNationalDigits("212612345")).toBe("212612345");
    expect(extractMoroccanNationalDigits("+212 6 12 34")).toBe("21261234");
  });

  it("strips spaces, dashes, dots, parentheses, and other non-numeric separators", () => {
    expect(extractMoroccanNationalDigits("(06)-12.34/56 78")).toBe("612345678");
    expect(extractMoroccanNationalDigits("5 22-00.00_00")).toBe("522000000");
  });

  it("preserves trunk 0 after +212/00212 and extra digits beyond 9", () => {
    expect(extractMoroccanNationalDigits("+212 06 12 34 56 78")).toBe("0612345678");
    expect(extractMoroccanNationalDigits("00212 06 12 34 56 78")).toBe("0612345678");
    expect(extractMoroccanNationalDigits("06 00 00 00 00 99")).toBe("60000000099");
  });
});

describe("formatMoroccanNationalInput", () => {
  it("returns empty string when no national digits remain", () => {
    expect(formatMoroccanNationalInput("")).toBe("");
    expect(formatMoroccanNationalInput("   ")).toBe("");
    expect(formatMoroccanNationalInput("---")).toBe("");
    expect(formatMoroccanNationalInput("0")).toBe("");
    expect(formatMoroccanNationalInput("00212")).toBe("");
  });

  it("formats local, international, and separated numbers into 1-2-2-2-2 groups", () => {
    expect(formatMoroccanNationalInput("0600000000")).toBe("6 00 00 00 00");
    expect(formatMoroccanNationalInput("07-00-11-22-33")).toBe("7 00 11 22 33");
    expect(formatMoroccanNationalInput("05.22.00.00.00")).toBe("5 22 00 00 00");
    expect(formatMoroccanNationalInput("+212 6 12 34 56 78")).toBe("6 12 34 56 78");
    expect(formatMoroccanNationalInput("00212 5 22 00 00 00")).toBe("5 22 00 00 00");
    expect(formatMoroccanNationalInput("212700112233")).toBe("7 00 11 22 33");
    expect(formatMoroccanNationalInput("(06) 12/34-56_78")).toBe("6 12 34 56 78");
  });

  it("formats incomplete inputs progressively for live typing", () => {
    expect(formatMoroccanNationalInput("06")).toBe("6");
    expect(formatMoroccanNationalInput("061")).toBe("6 1");
    expect(formatMoroccanNationalInput("0612")).toBe("6 12");
    expect(formatMoroccanNationalInput("06123")).toBe("6 12 3");
    expect(formatMoroccanNationalInput("06123456")).toBe("6 12 34 56");
    expect(formatMoroccanNationalInput("2126123456")).toBe("6 12 34 56");
    expect(formatMoroccanNationalInput("+212 6 12 34")).toBe("2 12 61 23 4");
  });

  it("keeps overflow digits beyond 9 visible after the fifth group", () => {
    expect(formatMoroccanNationalInput("06 12 34 56 78 9")).toBe("6 12 34 56 78 9");
    expect(formatMoroccanNationalInput("+212 6 12 34 56 78 90")).toBe("6 12 34 56 78 90");
  });

  it("does not strip 212 when digit count is 9 or fewer", () => {
    expect(formatMoroccanNationalInput("212612345")).toBe("2 12 61 23 45");
  });
});

describe("normalizeMoroccanPhone", () => {
  it("returns null for empty, whitespace, null, undefined, or prefix-only inputs", () => {
    expect(normalizeMoroccanPhone(undefined)).toBeNull();
    expect(normalizeMoroccanPhone(null)).toBeNull();
    expect(normalizeMoroccanPhone("")).toBeNull();
    expect(normalizeMoroccanPhone("   \t ")).toBeNull();
    expect(normalizeMoroccanPhone("---")).toBeNull();
    expect(normalizeMoroccanPhone("0")).toBeNull();
    expect(normalizeMoroccanPhone("00212")).toBeNull();
  });

  it("normalizes local and international inputs to E.164 +212", () => {
    expect(normalizeMoroccanPhone("06 00 00 00 00")).toBe("+212600000000");
    expect(normalizeMoroccanPhone("07-00-11-22-33")).toBe("+212700112233");
    expect(normalizeMoroccanPhone("05.22.00.00.00")).toBe("+212522000000");
    expect(normalizeMoroccanPhone("+212 6 12 34 56 78")).toBe("+212612345678");
    expect(normalizeMoroccanPhone("00212 6 12 34 56 78")).toBe("+212612345678");
    expect(normalizeMoroccanPhone("212700112233")).toBe("+212700112233");
    expect(normalizeMoroccanPhone("6 12 34 56 78")).toBe("+212612345678");
  });

  it("prefixes +212 onto extracted digits even when incomplete, overflowing, or 9-digit 212", () => {
    expect(normalizeMoroccanPhone("06 12 34")).toBe("+21261234");
    expect(normalizeMoroccanPhone("06 00 00 00 00 9")).toBe("+2126000000009");
    expect(normalizeMoroccanPhone("212612345")).toBe("+212212612345");
  });
});

describe("validateMoroccanPhone", () => {
  it("accepts empty, whitespace, null, and undefined as optional input", () => {
    expect(validateMoroccanPhone(undefined)).toEqual({ valid: true });
    expect(validateMoroccanPhone(null)).toEqual({ valid: true });
    expect(validateMoroccanPhone("")).toEqual({ valid: true });
    expect(validateMoroccanPhone("   \t\n ")).toEqual({ valid: true });
  });

  it("accepts valid 9-digit numbers starting with 5, 6, or 7 across formats", () => {
    const validInputs = [
      "06 00 00 00 00",
      "07 00 11 22 33",
      "05 22 00 00 00",
      "+212 6 12 34 56 78",
      "00212 7 00 11 22 33",
      "212522000000",
      "6-12-34-56-78",
      "(06) 12.34.56.78",
    ];

    for (const input of validInputs) {
      expect(validateMoroccanPhone(input)).toEqual({ valid: true });
    }
  });

  it("rejects incomplete numbers with fewer than 9 national digits", () => {
    const incompleteMessage =
      "Numéro marocain incomplet : 9 chiffres requis après +212 (ex. 6 12 34 56 78).";

    const incompleteInputs = [
      "06 12 34",
      "6 12 34 56 7",
      "2126123456",
      "+212 6 12",
      "---",
      "00212",
    ];

    for (const input of incompleteInputs) {
      expect(validateMoroccanPhone(input)).toEqual({
        valid: false,
        message: incompleteMessage,
      });
    }
  });

  it("rejects numbers exceeding 9 national digits, including +212 followed by trunk 0", () => {
    const tooLongMessage =
      "Numéro marocain trop long : maximum 9 chiffres après +212 (ex. 6 12 34 56 78).";

    const tooLongInputs = [
      "06 12 34 56 78 9",
      "+212 6 12 34 56 78 90",
      "00212 7 00 11 22 33 4",
      "+212 06 12 34 56 78",
    ];

    for (const input of tooLongInputs) {
      expect(validateMoroccanPhone(input)).toEqual({
        valid: false,
        message: tooLongMessage,
      });
    }
  });

  it("rejects 9-digit numbers with invalid national prefixes", () => {
    const invalidPrefixMessage =
      "Numéro marocain invalide : doit commencer par 6, 7 ou 5 après +212.";

    const invalidPrefixInputs = [
      "01 00 00 00 00",
      "02 00 00 00 00",
      "8 00 00 00 00",
      "09 12 34 56 78",
      "212 612 345",
      "+212 8 00 00 00 00",
      "00212 1 00 00 00 00",
    ];

    for (const input of invalidPrefixInputs) {
      expect(validateMoroccanPhone(input)).toEqual({
        valid: false,
        message: invalidPrefixMessage,
      });
    }
  });
});
