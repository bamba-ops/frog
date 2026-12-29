"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { LOCALE_COOKIE_NAME } from "@/i18n/config";
import { profileUpdateSchema, type ProfileUpdateInput } from "@/lib/auth/schemas";
import { normalizeMoroccanPhone } from "@/lib/phone-ma";
import { createClient } from "@/lib/supabase/server";

const POLICY_VERSION = "2026-12-v1";

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function recordRegistrationConsentsAction(input: {
  acceptTerms: boolean;
  marketingEmail: boolean;
}) {
  if (input.acceptTerms !== true) {
    return { ok: false };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false };
  }

  const rows = [
    {
      user_id: user.id,
      consent_type: "terms_privacy",
      granted: true,
      policy_version: POLICY_VERSION,
    },
    {
      user_id: user.id,
      consent_type: "marketing_email",
      granted: Boolean(input.marketingEmail),
      policy_version: POLICY_VERSION,
    },
  ];

  const { error } = await supabase.from("consents").insert(rows);
  return { ok: !error };
}

export async function updateProfileAction(input: ProfileUpdateInput) {
  const parsed = profileUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid profile input",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false as const, error: "Authentication required" };
  }

  const { phone, preferredLocale } = parsed.data;
  const normalizedPhone = normalizeMoroccanPhone(phone);

  const { error } = await supabase
    .from("profiles")
    .update({
      phone: normalizedPhone,
      preferred_locale: preferredLocale,
    })
    .eq("id", user.id);

  if (error) {
    return {
      ok: false as const,
      error: "Unable to update profile. Please try again.",
    };
  }

  const cookieStore = await cookies();
  cookieStore.set(LOCALE_COOKIE_NAME, preferredLocale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });

  revalidatePath("/club");
  revalidatePath("/club/profile");
  return { ok: true as const };
}

export interface IssuedQrResult {
  ok: true;
  dataUrl: string;
  memberCode: string;
  expiresAt: string;
}

export async function issueMemberQrAction(): Promise<
  IssuedQrResult | { ok: false; error: string }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Authentication required" };
  }

  const { data, error } = await supabase.rpc("issue_member_qr_token");
  if (error || !data || typeof data !== "object" || Array.isArray(data)) {
    return {
      ok: false,
      error: "Unable to generate QR token",
    };
  }

  const payload = data as {
    token?: string;
    member_code?: string;
    expires_at?: string;
  };

  if (!payload.token || !payload.member_code || !payload.expires_at) {
    return { ok: false, error: "Invalid QR token payload" };
  }

  // Render high-contrast Forest Green (#294936) QR on Warm Paper (#FAF7F0)
  // Encodes ONLY the opaque server-validated token (frog_m_...), ZERO PII.
  const dataUrl = await QRCode.toDataURL(payload.token, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#294936",
      light: "#FAF7F0",
    },
  });

  return {
    ok: true,
    dataUrl,
    memberCode: payload.member_code,
    expiresAt: payload.expires_at,
  };
}
