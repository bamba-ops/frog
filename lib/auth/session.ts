import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";

export type StaffRoleName = "barista" | "manager" | "admin";

export interface MemberContext {
  userId: string;
  email: string;
  profile: Tables<"profiles">;
  membership: Tables<"memberships">;
  loyaltyAccount: Tables<"loyalty_accounts">;
  staffRoles: Tables<"staff_roles">[];
}

export const getCurrentAuthUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

/**
 * Server-enforced guard for `/club` routes.
 * Fetches profile, membership + joined loyalty_accounts (single query), and staff_roles in parallel
 * to eliminate sequential Supabase round-trips.
 */
export const requireMember = cache(async (): Promise<MemberContext> => {
  const user = await getCurrentAuthUser();
  if (!user) {
    redirect("/login");
  }

  const supabase = await createClient();

  const [profileRes, membershipRes, staffRolesRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase
      .from("memberships")
      .select("*, loyalty_accounts(*)")
      .eq("user_id", user.id)
      .single(),
    supabase
      .from("staff_roles")
      .select("*")
      .eq("user_id", user.id)
      .eq("is_active", true),
  ]);

  if (!profileRes.data || !membershipRes.data) {
    redirect("/login");
  }

  const { loyalty_accounts: joinedAccount, ...membership } = membershipRes.data;
  const loyaltyAccount = Array.isArray(joinedAccount)
    ? joinedAccount[0]
    : joinedAccount;

  if (!loyaltyAccount) {
    redirect("/login");
  }

  return {
    userId: user.id,
    email: user.email ?? "",
    profile: profileRes.data,
    membership,
    loyaltyAccount,
    staffRoles: staffRolesRes.data ?? [],
  };
});

/**
 * Server-enforced RBAC guard reading strictly from `public.staff_roles`
 * (never from user-editable JWT `user_metadata`).
 */
export async function requireStaffRole(
  allowedRoles: readonly StaffRoleName[],
  storeId?: number,
): Promise<MemberContext> {
  const ctx = await requireMember();

  const hasAccess = ctx.staffRoles.some(
    (sr) =>
      sr.is_active &&
      allowedRoles.includes(sr.role as StaffRoleName) &&
      (sr.role === "admin" ||
        sr.store_id === null ||
        storeId === undefined ||
        sr.store_id === storeId),
  );

  if (!hasAccess) {
    redirect("/club");
  }

  return ctx;
}
