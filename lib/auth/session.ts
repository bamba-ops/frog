import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import {
  AuthNetworkUnavailableError,
  isAuthNetworkError,
} from "@/lib/auth/network-error";

export type StaffRoleName = "barista" | "manager" | "admin";

export interface MemberContext {
  userId: string;
  email: string;
  profile: Tables<"profiles">;
  membership: Tables<"memberships">;
  loyaltyAccount: Tables<"loyalty_accounts">;
  staffRoles: Tables<"staff_roles">[];
}

export interface CurrentAuthUserResult {
  user: Awaited<
    ReturnType<Awaited<ReturnType<typeof createClient>>["auth"]["getUser"]>
  >["data"]["user"];
  networkError: boolean;
}

export const getCurrentAuthUserResult = cache(
  async (): Promise<CurrentAuthUserResult> => {
    try {
      const supabase = await createClient();
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (error && isAuthNetworkError(error)) {
        return { user: null, networkError: true };
      }

      return { user: user ?? null, networkError: false };
    } catch (err) {
      if (isAuthNetworkError(err)) {
        return { user: null, networkError: true };
      }
      return { user: null, networkError: false };
    }
  },
);

export const getCurrentAuthUser = cache(async () => {
  const { user } = await getCurrentAuthUserResult();
  return user;
});

export interface PublicMemberSummary {
  firstName: string;
  fullName: string;
  memberCode: string;
  pointsAvailable: number;
  isStaff: boolean;
  isAdminOrManager: boolean;
}

/**
 * Lightweight, non-redirecting session check for public layouts (e.g. PublicShell navbar).
 * Returns `null` with zero extra DB queries for anonymous visitors.
 * Gracefully returns `null` on offline/network errors so public pages never crash.
 */
export const getOptionalMemberSummary = cache(
  async (): Promise<PublicMemberSummary | null> => {
    try {
      const user = await getCurrentAuthUser();
      if (!user) {
        return null;
      }

      const supabase = await createClient();
      const [profileRes, membershipRes, staffRolesRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("full_name")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("memberships")
          .select("member_code, loyalty_accounts(points_available)")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("staff_roles")
          .select("role")
          .eq("user_id", user.id)
          .eq("is_active", true),
      ]);

      const fullName =
        profileRes.data?.full_name?.trim() ||
        (typeof user.user_metadata?.full_name === "string"
          ? user.user_metadata.full_name.trim()
          : "") ||
        user.email?.split("@")[0] ||
        "Member";

      const firstName = fullName.split(" ")[0] || fullName;
      const joined = membershipRes.data?.loyalty_accounts;
      const loyalty = Array.isArray(joined) ? joined[0] : joined;
      const activeRoles = staffRolesRes.data ?? [];
      const isStaff = activeRoles.length > 0;
      const isAdminOrManager = activeRoles.some(
        (r) => r.role === "manager" || r.role === "admin",
      );

      return {
        firstName,
        fullName,
        memberCode: membershipRes.data?.member_code ?? "",
        pointsAvailable: loyalty?.points_available ?? 0,
        isStaff,
        isAdminOrManager,
      };
    } catch {
      return null;
    }
  },
);

/**
 * Server-enforced guard for `/club` routes.
 * Fetches profile, membership + joined loyalty_accounts (single query), and staff_roles in parallel
 * to eliminate sequential Supabase round-trips.
 */
export const requireMember = cache(async (): Promise<MemberContext> => {
  const { user, networkError } = await getCurrentAuthUserResult();
  if (networkError) {
    throw new AuthNetworkUnavailableError();
  }
  if (!user) {
    redirect("/login");
  }

  const supabase = await createClient();

  let profileRes;
  let membershipRes;
  let staffRolesRes;

  try {
    [profileRes, membershipRes, staffRolesRes] = await Promise.all([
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
  } catch (err) {
    if (isAuthNetworkError(err)) {
      throw new AuthNetworkUnavailableError();
    }
    throw err;
  }

  if (
    isAuthNetworkError(profileRes.error) ||
    isAuthNetworkError(membershipRes.error) ||
    isAuthNetworkError(staffRolesRes.error)
  ) {
    throw new AuthNetworkUnavailableError();
  }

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
