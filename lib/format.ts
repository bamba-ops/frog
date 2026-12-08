export const CASA_TIMEZONE = "Africa/Casablanca" as const;

export type SupportedLocale = "fr" | "en" | "ar";

export function getLocaleDirection(locale: SupportedLocale): "ltr" | "rtl" {
  return locale === "ar" ? "rtl" : "ltr";
}

/**
 * Formats integer MAD centimes (e.g. 4500 -> "45 DH" or "45,50 DH").
 * Never accepts floating-point DH values to prevent rounding drift.
 */
export function formatMad(
  centimes: number,
  options: { locale?: SupportedLocale; showZeroDecimals?: boolean } = {},
): string {
  if (!Number.isInteger(centimes)) {
    throw new RangeError(`Expected integer centimes, received ${centimes}`);
  }

  const { locale = "fr", showZeroDecimals = false } = options;
  const hasCents = centimes % 100 !== 0;
  const dh = centimes / 100;

  const formattedNumber = new Intl.NumberFormat(locale === "fr" ? "fr-MA" : "en-US", {
    minimumFractionDigits: hasCents || showZeroDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(dh);

  return `${formattedNumber} DH`;
}

export function formatCasablancaDate(
  dateInput: Date | string,
  locale: SupportedLocale = "fr",
  options: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
  },
): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const intlLocale = locale === "fr" ? "fr-MA" : locale === "ar" ? "ar-MA" : "en-GB";

  return new Intl.DateTimeFormat(intlLocale, {
    ...options,
    timeZone: CASA_TIMEZONE,
  }).format(date);
}

export function formatCasablancaTime(
  dateInput: Date | string,
  locale: SupportedLocale = "fr",
): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const intlLocale = locale === "fr" ? "fr-MA" : locale === "ar" ? "ar-MA" : "en-GB";

  return new Intl.DateTimeFormat(intlLocale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: CASA_TIMEZONE,
  }).format(date);
}
