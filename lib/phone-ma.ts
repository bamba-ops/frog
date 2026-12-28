/**
 * Moroccan phone number helpers (+212).
 * Valid Moroccan national numbers have 9 digits after +212 starting with 5, 6, or 7
 * (e.g. +212 6 12 34 56 78, +212 7 12 34 56 78, +212 5 22 12 34 56).
 */

/**
 * Extracts national digits (stripping leading +212 / 00212 / 212 or leading 0).
 */
export function extractMoroccanNationalDigits(raw: string): string {
  const digitsOnly = raw.replace(/\D/g, "");
  if (!digitsOnly) return "";

  if (digitsOnly.startsWith("00212")) {
    return digitsOnly.slice(5);
  }
  if (digitsOnly.startsWith("212") && digitsOnly.length > 9) {
    return digitsOnly.slice(3);
  }
  if (digitsOnly.startsWith("0")) {
    return digitsOnly.slice(1);
  }
  return digitsOnly;
}

/**
 * Formats national digits for live typing display: "6 12 34 56 78".
 * Keeps extra digits beyond 9 visible so the user immediately sees the length error.
 */
export function formatMoroccanNationalInput(raw: string): string {
  const digits = extractMoroccanNationalDigits(raw);
  if (!digits) return "";

  const p1 = digits.slice(0, 1);
  const p2 = digits.slice(1, 3);
  const p3 = digits.slice(3, 5);
  const p4 = digits.slice(5, 7);
  const p5 = digits.slice(7, 9);
  const overflow = digits.slice(9);

  const grouped = [p1, p2, p3, p4, p5].filter(Boolean).join(" ");
  return overflow ? `${grouped} ${overflow}` : grouped;
}

/**
 * Normalizes a valid Moroccan phone input to E.164 ("+212612345678"), or returns null if empty.
 */
export function normalizeMoroccanPhone(raw: string | undefined | null): string | null {
  if (!raw || raw.trim() === "") return null;
  const digits = extractMoroccanNationalDigits(raw);
  if (!digits) return null;
  return `+212${digits}`;
}

export function validateMoroccanPhone(
  raw: string | undefined | null,
): { valid: true } | { valid: false; message: string } {
  if (!raw || raw.trim() === "") {
    return { valid: true };
  }

  const digits = extractMoroccanNationalDigits(raw);

  if (digits.length > 9) {
    return {
      valid: false,
      message:
        "Numéro marocain trop long : maximum 9 chiffres après +212 (ex. 6 12 34 56 78).",
    };
  }

  if (digits.length < 9) {
    return {
      valid: false,
      message:
        "Numéro marocain incomplet : 9 chiffres requis après +212 (ex. 6 12 34 56 78).",
    };
  }

  if (!/^[567]\d{8}$/.test(digits)) {
    return {
      valid: false,
      message:
        "Numéro marocain invalide : doit commencer par 6, 7 ou 5 après +212.",
    };
  }

  return { valid: true };
}
