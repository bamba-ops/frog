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

const DATETIME_LOCAL_REGEX = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function getCasablancaParts(date: Date): {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: CASA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const map = new Map<string, string>();
  for (const part of parts) {
    if (part.type !== "literal") {
      map.set(part.type, part.value);
    }
  }

  const rawHour = map.get("hour") ?? "00";
  return {
    year: map.get("year") ?? "1970",
    month: map.get("month") ?? "01",
    day: map.get("day") ?? "01",
    hour: rawHour === "24" ? "00" : rawHour,
    minute: map.get("minute") ?? "00",
    second: map.get("second") ?? "00",
  };
}

function getCasablancaOffsetMs(utcMs: number): number {
  const p = getCasablancaParts(new Date(utcMs));
  const asUtcMs = Date.UTC(
    Number.parseInt(p.year, 10),
    Number.parseInt(p.month, 10) - 1,
    Number.parseInt(p.day, 10),
    Number.parseInt(p.hour, 10),
    Number.parseInt(p.minute, 10),
    Number.parseInt(p.second, 10),
    0,
  );
  return asUtcMs - utcMs;
}

/**
 * Converts an ISO timestamp into wall-clock `Africa/Casablanca` `YYYY-MM-DDTHH:mm`
 * suitable for HTML `<input type="datetime-local">`. Returns `""` on invalid input.
 */
export function isoToCasablancaDatetimeLocal(iso: string): string {
  if (!iso) {
    return "";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: CASA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const map = new Map<string, string>();
  for (const part of parts) {
    if (part.type !== "literal") {
      map.set(part.type, part.value);
    }
  }

  const year = map.get("year");
  const month = map.get("month");
  const day = map.get("day");
  const rawHour = map.get("hour");
  const minute = map.get("minute");
  if (!year || !month || !day || !rawHour || !minute) {
    return "";
  }
  const hour = rawHour === "24" ? "00" : rawHour;
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

/**
 * Converts a wall-clock `Africa/Casablanca` `YYYY-MM-DDTHH:mm` string into an
 * exact UTC ISO timestamp, dynamically handling UTC+1 and Ramadan UTC+0 transitions
 * without depending on the host machine timezone. Returns `null` on invalid input.
 */
export function casablancaDatetimeLocalToIso(localValue: string): string | null {
  const match = DATETIME_LOCAL_REGEX.exec(localValue.trim());
  if (!match) {
    return null;
  }

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const hour = Number.parseInt(match[4], 10);
  const minute = Number.parseInt(match[5], 10);

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }

  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const checkDate = new Date(naiveUtcMs);
  if (
    Number.isNaN(naiveUtcMs) ||
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day ||
    checkDate.getUTCHours() !== hour ||
    checkDate.getUTCMinutes() !== minute
  ) {
    return null;
  }

  let candidateUtcMs = naiveUtcMs;
  for (let i = 0; i < 2; i += 1) {
    const offsetMs = getCasablancaOffsetMs(candidateUtcMs);
    candidateUtcMs = naiveUtcMs - offsetMs;
  }

  return new Date(candidateUtcMs).toISOString();
}
