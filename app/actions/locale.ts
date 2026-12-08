"use server";

import { cookies } from "next/headers";
import { isSupportedLocale, LOCALE_COOKIE_NAME } from "@/i18n/config";

export async function setUserLocale(nextLocale: string) {
  if (!isSupportedLocale(nextLocale)) {
    return;
  }

  const cookieStore = await cookies();
  cookieStore.set(LOCALE_COOKIE_NAME, nextLocale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}
