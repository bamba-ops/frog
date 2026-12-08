import type { SupportedLocale } from "@/lib/format";

export const LOCALES: readonly SupportedLocale[] = ["fr", "en"] as const;
export const DEFAULT_LOCALE: SupportedLocale = "fr";
export const LOCALE_COOKIE_NAME = "FROG_LOCALE";

export function isSupportedLocale(value: string | undefined): value is "fr" | "en" {
  return value === "fr" || value === "en";
}
