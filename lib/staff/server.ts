import {
  requireStaffRole,
  type MemberContext,
  type StaffRoleName,
} from "@/lib/auth/session";
import { DRAFT_LOYALTY_RULE_D004, mapLoyaltyRuleRow } from "@/lib/loyalty/rules";
import type { LoyaltyRuleConfig, LoyaltyScope } from "@/lib/loyalty/schemas";
import {
  mapLoyaltyError,
  recordVerifiedSaleForStaff,
  type LoyaltyActionResult,
  type LoyaltySupabaseClient,
  type MappedLoyaltyError,
  type RecordVerifiedSaleResult,
} from "@/lib/loyalty/server";
import type { Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import {
  counterSaleInputSchema,
  reconcileManualSaleInputSchema,
  staffLookupInputSchema,
  type CounterSaleInput,
  type ReconcileManualSaleInput,
  type StaffLookupInput,
} from "./schemas";

export interface StaffStoreSummary {
  id: number;
  slug: string;
  name: string;
  city: string;
  timezone: string;
}

export interface UnreconciledManualSaleRow {
  id: number;
  storeId: number;
  membershipId: number;
  externalReceiptId: string;
  status: string;
  grossCentimes: number;
  discountCentimes: number;
  netPaidCentimes: number;
  pointsEarned: number;
  pointsRedeemed: number;
  createdAt: string;
}

export interface StaffDeskContext {
  staffUserId: string;
  staffFullName: string;
  highestRole: StaffRoleName;
  canReconcile: boolean;
  stores: StaffStoreSummary[];
  rule: LoyaltyRuleConfig;
  unreconciledManualSales: UnreconciledManualSaleRow[];
}

export type StaffLookupKind = "redemption_qr" | "member_qr" | "member_code";

export interface StaffLookupActiveHold {
  holdId: number;
  rewardId: number;
  pointsReserved: number;
  discountCentimes: number;
  minSpendCentimes: number;
  eligibleScopes: LoyaltyScope[];
  expiresAt: string;
}

export interface StaffLookupMemberResult {
  lookupKind: StaffLookupKind;
  membershipId: number;
  memberCode: string;
  status: string;
  fullName: string;
  maskedPhone: string | null;
  pointsAvailable: number;
  pointsHeld: number;
  spendCarryCentimes: number;
  negativeDebtPoints: number;
  activeHold: StaffLookupActiveHold | null;
}

export interface ReconcileManualSaleResult {
  saleId: number;
  reconciledAt: string;
  reconciledBy: string;
  alreadyReconciled: boolean;
}

export interface StaffServerDeps {
  createClient?: () => Promise<LoyaltySupabaseClient>;
  requireStaffRole?: (
    allowedRoles: readonly StaffRoleName[],
    storeId?: number,
  ) => Promise<MemberContext>;
}

/**
 * Local minimal RPC interface for `reconcile_manual_sale` until the local
 * migration is applied and regenerated into `database.types.ts`.
 */
interface ReconcileManualSaleRpcClient {
  rpc(
    fn: "reconcile_manual_sale",
    args: { p_sale_id: number; p_note?: string },
  ): Promise<{ data: unknown; error: unknown }>;
}

function validationError(message: string): MappedLoyaltyError {
  return {
    code: "validation",
    message,
    sqlstate: "22023",
  };
}

function unauthorizedError(message: string): MappedLoyaltyError {
  return {
    code: "unauthorized",
    message,
    sqlstate: "42501",
  };
}

function hasStaffRoleForStore(
  staffRoles: readonly Tables<"staff_roles">[],
  allowedRoles: readonly StaffRoleName[],
  storeId?: number,
): boolean {
  return staffRoles.some(
    (sr) =>
      sr.is_active &&
      allowedRoles.includes(sr.role as StaffRoleName) &&
      (sr.role === "admin" ||
        sr.store_id === null ||
        storeId === undefined ||
        sr.store_id === storeId),
  );
}

function resolveHighestRole(
  staffRoles: readonly Tables<"staff_roles">[],
): StaffRoleName {
  const active = staffRoles.filter((sr) => sr.is_active);
  if (active.some((sr) => sr.role === "admin")) {
    return "admin";
  }
  if (active.some((sr) => sr.role === "manager")) {
    return "manager";
  }
  return "barista";
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toLoyaltyScopes(raw: unknown): LoyaltyScope[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter(
    (item): item is LoyaltyScope =>
      item === "drink" || item === "food" || item === "merch",
  );
}

function toLookupKind(raw: unknown): StaffLookupKind {
  if (
    raw === "redemption_qr" ||
    raw === "member_qr" ||
    raw === "member_code"
  ) {
    return raw;
  }
  return "member_code";
}

function resolveEffectiveRule(
  rows: readonly Tables<"loyalty_rule_versions">[] | null | undefined,
): LoyaltyRuleConfig {
  if (!rows || rows.length === 0) {
    return DRAFT_LOYALTY_RULE_D004;
  }

  const active = rows.find((row) => row.status === "active");
  if (active) {
    return mapLoyaltyRuleRow(active);
  }

  const latestDraft = rows
    .filter((row) => row.status === "draft")
    .sort((a, b) => b.version_number - a.version_number)[0];

  if (latestDraft) {
    return mapLoyaltyRuleRow(latestDraft);
  }

  return DRAFT_LOYALTY_RULE_D004;
}

/**
 * Loads the authenticated staff desk context for `/staff/scan`:
 * accessible active stores, effective loyalty rule (active else latest draft),
 * and (for managers/admins) the latest 20 unreconciled `staff_manual` sales.
 */
export async function getStaffDeskContext(
  deps?: StaffServerDeps,
): Promise<StaffDeskContext> {
  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(["barista", "manager", "admin"]);
  const activeRoles = ctx.staffRoles.filter((sr) => sr.is_active);
  const highestRole = resolveHighestRole(activeRoles);
  const canReconcile = activeRoles.some(
    (sr) => sr.role === "manager" || sr.role === "admin",
  );

  const hasGlobalStoreAccess = activeRoles.some(
    (sr) => sr.role === "admin" || sr.store_id === null,
  );
  const allowedStoreIds = Array.from(
    new Set(
      activeRoles
        .map((sr) => sr.store_id)
        .filter((id): id is number => typeof id === "number"),
    ),
  );

  const hasGlobalReconcileAccess = activeRoles.some(
    (sr) =>
      sr.role === "admin" || (sr.role === "manager" && sr.store_id === null),
  );
  const managerStoreIds = Array.from(
    new Set(
      activeRoles
        .filter((sr) => sr.role === "manager" && typeof sr.store_id === "number")
        .map((sr) => sr.store_id as number),
    ),
  );

  const supabase = await getClient();

  type StoreDbRow = Pick<
    Tables<"stores">,
    "id" | "slug" | "name" | "city" | "timezone"
  >;
  type UnreconciledSaleDbRow = Pick<
    Tables<"sales">,
    | "id"
    | "store_id"
    | "membership_id"
    | "external_receipt_id"
    | "status"
    | "gross_centimes"
    | "discount_centimes"
    | "net_paid_centimes"
    | "points_earned"
    | "points_redeemed"
    | "created_at"
  >;

  const storesPromise: PromiseLike<{
    data: StoreDbRow[] | null;
    error: unknown;
  }> =
    !hasGlobalStoreAccess && allowedStoreIds.length === 0
      ? Promise.resolve({ data: [] as StoreDbRow[], error: null })
      : (() => {
          let query = supabase
            .from("stores")
            .select("id, slug, name, city, timezone")
            .eq("is_active", true)
            .order("id", { ascending: true });

          if (!hasGlobalStoreAccess) {
            query = query.in("id", allowedStoreIds);
          }

          return query;
        })();

  const rulesPromise = supabase
    .from("loyalty_rule_versions")
    .select("*")
    .in("status", ["active", "draft"])
    .order("version_number", { ascending: false });

  const unreconciledPromise: PromiseLike<{
    data: UnreconciledSaleDbRow[] | null;
    error: unknown;
  }> =
    !canReconcile || (!hasGlobalReconcileAccess && managerStoreIds.length === 0)
      ? Promise.resolve({ data: [] as UnreconciledSaleDbRow[], error: null })
      : (() => {
          let query = supabase
            .from("sales")
            .select(
              "id, store_id, membership_id, external_receipt_id, status, gross_centimes, discount_centimes, net_paid_centimes, points_earned, points_redeemed, created_at",
            )
            .eq("source", "staff_manual")
            .is("reconciled_at", null)
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(20);

          if (!hasGlobalReconcileAccess) {
            query = query.in("store_id", managerStoreIds);
          }

          return query;
        })();

  const [storesRes, rulesRes, unreconciledRes] = await Promise.all([
    storesPromise,
    rulesPromise,
    unreconciledPromise,
  ]);

  if (storesRes.error || unreconciledRes.error) {
    throw new Error("Unable to load staff desk context");
  }

  const stores: StaffStoreSummary[] = (storesRes.data ?? []).map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    city: row.city,
    timezone: row.timezone,
  }));

  const rule = rulesRes.error
    ? DRAFT_LOYALTY_RULE_D004
    : resolveEffectiveRule(rulesRes.data);

  const unreconciledManualSales: UnreconciledManualSaleRow[] = (
    unreconciledRes.data ?? []
  ).map((row) => ({
    id: row.id,
    storeId: row.store_id,
    membershipId: row.membership_id,
    externalReceiptId: row.external_receipt_id,
    status: row.status,
    grossCentimes: row.gross_centimes,
    discountCentimes: row.discount_centimes,
    netPaidCentimes: row.net_paid_centimes,
    pointsEarned: row.points_earned,
    pointsRedeemed: row.points_redeemed,
    createdAt: row.created_at,
  }));

  return {
    staffUserId: ctx.userId,
    staffFullName: ctx.profile.full_name,
    highestRole,
    canReconcile,
    stores,
    rule,
    unreconciledManualSales,
  };
}

/**
 * Looks up a member via member QR (`frog_m_`), redemption QR (`frog_r_`), or
 * `member_code` for an authorized store staff member.
 * Strictly projects minimal non-PII fields (`maskedPhone` only; never email or full phone).
 */
export async function lookupMemberForStaffServer(
  input: StaffLookupInput,
  deps?: StaffServerDeps,
): Promise<LoyaltyActionResult<StaffLookupMemberResult>> {
  const parsed = staffLookupInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid scanner lookup input",
      ),
    };
  }

  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(
    ["barista", "manager", "admin"],
    parsed.data.storeId,
  );
  if (
    !hasStaffRoleForStore(
      ctx.staffRoles,
      ["barista", "manager", "admin"],
      parsed.data.storeId,
    )
  ) {
    return {
      ok: false,
      error: unauthorizedError(
        "Staff role for the target store is required for scanner lookup.",
      ),
    };
  }

  const supabase = await getClient();
  const { data, error } = await supabase.rpc("lookup_member_for_staff", {
    p_query: parsed.data.query,
    p_store_id: parsed.data.storeId,
  });

  if (error) {
    return { ok: false, error: mapLoyaltyError(error) };
  }

  if (!isPlainRecord(data) || typeof data.membership_id !== "number") {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Invalid member lookup response from server.",
      },
    };
  }

  const rawHold = isPlainRecord(data.active_hold) ? data.active_hold : null;
  const activeHold: StaffLookupActiveHold | null =
    rawHold && typeof rawHold.hold_id === "number"
      ? {
          holdId: rawHold.hold_id,
          rewardId:
            typeof rawHold.reward_id === "number" ? rawHold.reward_id : 0,
          pointsReserved:
            typeof rawHold.points_reserved === "number"
              ? rawHold.points_reserved
              : 0,
          discountCentimes:
            typeof rawHold.discount_centimes === "number"
              ? rawHold.discount_centimes
              : 0,
          minSpendCentimes:
            typeof rawHold.min_spend_centimes === "number"
              ? rawHold.min_spend_centimes
              : 0,
          eligibleScopes: toLoyaltyScopes(rawHold.eligible_scopes),
          expiresAt:
            typeof rawHold.expires_at === "string" ? rawHold.expires_at : "",
        }
      : null;

  return {
    ok: true,
    data: {
      lookupKind: toLookupKind(data.lookup_kind),
      membershipId: data.membership_id,
      memberCode:
        typeof data.member_code === "string" ? data.member_code : "",
      status: typeof data.status === "string" ? data.status : "active",
      fullName: typeof data.full_name === "string" ? data.full_name : "",
      maskedPhone:
        typeof data.masked_phone === "string" ? data.masked_phone : null,
      pointsAvailable:
        typeof data.points_available === "number" ? data.points_available : 0,
      pointsHeld: typeof data.points_held === "number" ? data.points_held : 0,
      spendCarryCentimes:
        typeof data.spend_carry_centimes === "number"
          ? data.spend_carry_centimes
          : 0,
      negativeDebtPoints:
        typeof data.negative_debt_points === "number"
          ? data.negative_debt_points
          : 0,
      activeHold,
    },
  };
}

/**
 * Records a counter sale for an authorized store staff member.
 * Always forces `source: "staff_manual"` for Saphir end-of-day reconciliation (D005).
 */
export async function recordCounterSaleForStaffServer(
  input: CounterSaleInput,
  deps?: StaffServerDeps,
): Promise<LoyaltyActionResult<RecordVerifiedSaleResult>> {
  const parsed = counterSaleInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid counter sale input",
      ),
    };
  }

  return recordVerifiedSaleForStaff(
    {
      storeId: parsed.data.storeId,
      membershipId: parsed.data.membershipId,
      externalReceiptId: parsed.data.externalReceiptId,
      eligibleCafeCentimes: parsed.data.eligibleCafeCentimes,
      eligibleMerchCentimes: parsed.data.eligibleMerchCentimes,
      nonEligibleCentimes: parsed.data.nonEligibleCentimes,
      redemptionHoldId: parsed.data.redemptionHoldId,
      idempotencyKey: parsed.data.idempotencyKey,
      source: "staff_manual",
    },
    deps,
  );
}

/**
 * Reconciles a `staff_manual` counter receipt against Saphir Z-reports (D005).
 * Strictly limited to `manager` and `admin` roles.
 */
export async function reconcileManualSaleForManagerServer(
  input: ReconcileManualSaleInput,
  deps?: StaffServerDeps,
): Promise<LoyaltyActionResult<ReconcileManualSaleResult>> {
  const parsed = reconcileManualSaleInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid reconciliation input",
      ),
    };
  }

  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(["manager", "admin"]);
  if (!hasStaffRoleForStore(ctx.staffRoles, ["manager", "admin"])) {
    return {
      ok: false,
      error: unauthorizedError(
        "Manager or Admin role is required to reconcile manual receipts.",
      ),
    };
  }

  const supabase = await getClient();
  const rpcClient = supabase as unknown as ReconcileManualSaleRpcClient;
  const { data, error } = await rpcClient.rpc("reconcile_manual_sale", {
    p_sale_id: parsed.data.saleId,
    p_note: parsed.data.note ?? undefined,
  });

  if (error) {
    return { ok: false, error: mapLoyaltyError(error) };
  }

  if (!isPlainRecord(data) || typeof data.sale_id !== "number") {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Invalid manual sale reconciliation response from server.",
      },
    };
  }

  return {
    ok: true,
    data: {
      saleId: data.sale_id,
      reconciledAt:
        typeof data.reconciled_at === "string" ? data.reconciled_at : "",
      reconciledBy:
        typeof data.reconciled_by === "string" ? data.reconciled_by : "",
      alreadyReconciled: data.already_reconciled === true,
    },
  };
}
