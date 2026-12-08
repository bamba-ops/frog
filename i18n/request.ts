import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { DEFAULT_LOCALE, isSupportedLocale, LOCALE_COOKIE_NAME } from "@/i18n/config";

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const raw = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
  const locale = isSupportedLocale(raw) ? raw : DEFAULT_LOCALE;

  return {
    locale,
    timeZone: "Africa/Casablanca",
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});
