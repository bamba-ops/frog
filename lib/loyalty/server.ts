import QRCode from "qrcode";
import {
  requireMember,
  requireStaffRole,
  type MemberContext,
  type StaffRoleName,
} from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import {
  DRAFT_LOYALTY_RULE_D004,
  mapLoyaltyRuleRow,
  mapRewardRow,
} from "./rules";
import {
  processSaleRefundInputSchema,
  recordVerifiedSaleInputSchema,
  releaseRewardHoldInputSchema,
  reserveRewardHoldInputSchema,
  type LoyaltyRuleConfig,
  type LoyaltyScope,
  type ProcessSaleRefundInput,
  type RecordVerifiedSaleInput,
  type ReleaseRewardHoldInput,
  type ReserveRewardHoldInput,
  type RewardConfig,
} from "./schemas";

export type LoyaltySupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type LoyaltyErrorCode =
  | "unauthorized"
  | "conflict"
  | "business_rule"
  | "not_found"
  | "validation"
  | "unknown";

export interface MappedLoyaltyError {
  code: LoyaltyErrorCode;
  message: string;
  sqlstate?: string;
}

export type LoyaltyActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: MappedLoyaltyError };

export interface LoyaltyServerDeps {
  createClient?: () => Promise<LoyaltySupabaseClient>;
  requireMember?: () => Promise<MemberContext>;
  requireStaffRole?: (
    allowedRoles: readonly StaffRoleName[],
    storeId?: number,
  ) => Promise<MemberContext>;
  generateQrDataUrl?: (token: string) => Promise<string>;
}

export interface ActiveRedemptionHoldSnapshot {
  id: number;
  rewardId: number;
  ruleVersionId: number;
  pointsReserved: number;
  discountCentimes: number;
  minSpendCentimes: number;
  eligibleScopes: LoyaltyScope[];
  status: string;
  expiresAt: string;
  createdAt: string;
}

export interface LoyaltyLedgerEntrySnapshot {
  id: number;
  entryType: string;
  pointsDelta: number;
  balanceAfter: number;
  carryAfterCentimes: number;
  ruleVersionId: number;
  saleId: number | null;
  refundId: number | null;
  redemptionHoldId: number | null;
  reason: string;
  createdAt: string;
}

export interface MemberSaleSnapshot {
  id: number;
  storeId: number;
  externalReceiptId: string;
  source: string;
  status: string;
  grossCentimes: number;
  eligibleCafeCentimes: number;
  eligibleMerchCentimes: number;
  discountCentimes: number;
  netPaidCentimes: number;
  eligibleNetSpendCentimes: number;
  pointsEarned: number;
  pointsRedeemed: number;
  carryBeforeCentimes: number;
  carryAfterCentimes: number;
  redemptionHoldId: number | null;
  createdAt: string;
}

export interface MemberWalletSnapshot {
  membershipId: number;
  memberCode: string;
  membershipStatus: string;
  tierLabel: string;
  pointsAvailable: number;
  pointsHeld: number;
  lifetimePointsEarned: number;
  spendCarryCentimes: number;
  negativeDebtPoints: number;
  rule: LoyaltyRuleConfig;
  rewards: RewardConfig[];
  activeHold: ActiveRedemptionHoldSnapshot | null;
  ledger: LoyaltyLedgerEntrySnapshot[];
  recentSales: MemberSaleSnapshot[];
}

export interface ReserveRewardHoldResult {
  holdId: number;
  status: string;
  expiresAt: string;
  pointsReserved: number;
  discountCentimes: number;
  minSpendCentimes: number;
  eligibleScopes: string[];
  idempotentReplay: boolean;
  qrDataUrl: string | null;
}

export interface ReleaseRewardHoldResult {
  holdId: number;
  status: string;
}

export interface RecordVerifiedSaleResult {
  saleId: number;
  pointsEarned: number;
  pointsRedeemed: number;
  discountCentimes: number;
  netPaidCentimes: number;
  balanceAfter: number;
  carryAfterCentimes: number;
  idempotentReplay: boolean;
}

export interface ProcessSaleRefundResult {
  refundId: number;
  saleStatus: string;
  pointsReversed: number;
  pointsRestored: number;
  debtPointsAdded: number;
  balanceAfter: number | null;
  carryAfterCentimes: number | null;
  idempotentReplay: boolean;
}

const SQLSTATE_MAP: Record<
  string,
  { code: LoyaltyErrorCode; message: string }
> = {
  "42501": {
    code: "unauthorized",
    message: "You are not authorized to perform this loyalty operation.",
  },
  "23505": {
    code: "conflict",
    message:
      "This request conflicts with an existing record, receipt, or active hold.",
  },
  P0001: {
    code: "business_rule",
    message: "This operation violates a loyalty balance or eligibility rule.",
  },
  P0002: {
    code: "not_found",
    message: "The requested loyalty record could not be found.",
  },
  "22023": {
    code: "validation",
    message: "The submitted loyalty parameters are invalid.",
  },
};

/**
 * Maps PostgreSQL/PostgREST error codes to sanitized domain error categories
 * without leaking internal schema, constraint, or SQL details.
 */
export function mapLoyaltyError(error: unknown): MappedLoyaltyError {
  if (error && typeof error === "object") {
    const record = error as { code?: unknown };
    const sqlstate =
      typeof record.code === "string" ? record.code.trim() : undefined;
    if (sqlstate && sqlstate in SQLSTATE_MAP) {
      const mapped = SQLSTATE_MAP[sqlstate];
      return {
        code: mapped.code,
        message: mapped.message,
        sqlstate,
      };
    }
    if (sqlstate) {
      return {
        code: "unknown",
        message: "An unexpected loyalty error occurred.",
        sqlstate,
      };
    }
  }

  return {
    code: "unknown",
    message: "An unexpected loyalty error occurred.",
  };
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

async function defaultGenerateQrDataUrl(token: string): Promise<string> {
  return QRCode.toDataURL(token, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#294936",
      light: "#FAF7F0",
    },
  });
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
 * Loads the authenticated member's non-PII wallet snapshot in parallel:
 * active rewards, most recent active hold, latest 50 ledger rows,
 * effective loyalty rule (active else latest draft), and latest 10 sales.
 */
export async function getMemberWalletSnapshot(
  deps?: LoyaltyServerDeps,
): Promise<MemberWalletSnapshot> {
  const getMember = deps?.requireMember ?? requireMember;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getMember();
  const supabase = await getClient();

  const [rewardsRes, holdRes, ledgerRes, rulesRes, salesRes] = await Promise.all([
    supabase
      .from("rewards")
      .select(
        "id, code, title_fr, title_en, description_fr, description_en, points_cost, discount_centimes, min_eligible_spend_centimes, eligible_scopes, is_active, is_draft, sort_order, created_at, updated_at",
      )
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("redemption_holds")
      .select(
        "id, reward_id, rule_version_id, points_reserved, discount_centimes_snapshot, min_spend_centimes_snapshot, eligible_scopes_snapshot, status, expires_at, created_at",
      )
      .eq("membership_id", ctx.membership.id)
      .eq("status", "reserved")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("loyalty_ledger")
      .select(
        "id, entry_type, points_delta, balance_after, carry_after_centimes, rule_version_id, sale_id, refund_id, redemption_hold_id, reason, created_at",
      )
      .eq("membership_id", ctx.membership.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(50),
    supabase
      .from("loyalty_rule_versions")
      .select("*")
      .in("status", ["active", "draft"])
      .order("version_number", { ascending: false }),
    supabase
      .from("sales")
      .select(
        "id, store_id, external_receipt_id, source, status, gross_centimes, eligible_cafe_centimes, eligible_merch_centimes, discount_centimes, net_paid_centimes, eligible_net_spend_centimes, points_earned, points_redeemed, carry_before_centimes, carry_after_centimes, redemption_hold_id, created_at",
      )
      .eq("membership_id", ctx.membership.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(10),
  ]);

  if (rewardsRes.error || holdRes.error || ledgerRes.error || salesRes.error) {
    throw new Error("Unable to load member loyalty wallet snapshot");
  }

  const rewards = (rewardsRes.data ?? []).map((row) => mapRewardRow(row));
  const activeHoldRow = holdRes.data;
  const activeHold: ActiveRedemptionHoldSnapshot | null = activeHoldRow
    ? {
        id: activeHoldRow.id,
        rewardId: activeHoldRow.reward_id,
        ruleVersionId: activeHoldRow.rule_version_id,
        pointsReserved: activeHoldRow.points_reserved,
        discountCentimes: activeHoldRow.discount_centimes_snapshot,
        minSpendCentimes: activeHoldRow.min_spend_centimes_snapshot,
        eligibleScopes: toLoyaltyScopes(activeHoldRow.eligible_scopes_snapshot),
        status: activeHoldRow.status,
        expiresAt: activeHoldRow.expires_at,
        createdAt: activeHoldRow.created_at,
      }
    : null;

  const ledger: LoyaltyLedgerEntrySnapshot[] = (ledgerRes.data ?? []).map(
    (row) => ({
      id: row.id,
      entryType: row.entry_type,
      pointsDelta: row.points_delta,
      balanceAfter: row.balance_after,
      carryAfterCentimes: row.carry_after_centimes,
      ruleVersionId: row.rule_version_id,
      saleId: row.sale_id,
      refundId: row.refund_id,
      redemptionHoldId: row.redemption_hold_id,
      reason: row.reason,
      createdAt: row.created_at,
    }),
  );

  const recentSales: MemberSaleSnapshot[] = (salesRes.data ?? []).map(
    (row) => ({
      id: row.id,
      storeId: row.store_id,
      externalReceiptId: row.external_receipt_id,
      source: row.source,
      status: row.status,
      grossCentimes: row.gross_centimes,
      eligibleCafeCentimes: row.eligible_cafe_centimes,
      eligibleMerchCentimes: row.eligible_merch_centimes,
      discountCentimes: row.discount_centimes,
      netPaidCentimes: row.net_paid_centimes,
      eligibleNetSpendCentimes: row.eligible_net_spend_centimes,
      pointsEarned: row.points_earned,
      pointsRedeemed: row.points_redeemed,
      carryBeforeCentimes: row.carry_before_centimes,
      carryAfterCentimes: row.carry_after_centimes,
      redemptionHoldId: row.redemption_hold_id,
      createdAt: row.created_at,
    }),
  );

  const rule = rulesRes.error
    ? DRAFT_LOYALTY_RULE_D004
    : resolveEffectiveRule(rulesRes.data);

  return {
    membershipId: ctx.membership.id,
    memberCode: ctx.membership.member_code,
    membershipStatus: ctx.membership.status,
    tierLabel: ctx.membership.tier_label,
    pointsAvailable: ctx.loyaltyAccount.points_available,
    pointsHeld: ctx.loyaltyAccount.points_held,
    lifetimePointsEarned: ctx.loyaltyAccount.lifetime_points_earned,
    spendCarryCentimes: ctx.loyaltyAccount.spend_carry_centimes,
    negativeDebtPoints: ctx.loyaltyAccount.negative_debt_points,
    rule,
    rewards,
    activeHold,
    ledger,
    recentSales,
  };
}

/**
 * Reserves an atomic reward hold for the authenticated member and generates
 * an opaque QR data URL only when a new `frog_r_...` token is issued.
 */
export async function reserveRewardHoldForMember(
  input: ReserveRewardHoldInput,
  deps?: LoyaltyServerDeps,
): Promise<LoyaltyActionResult<ReserveRewardHoldResult>> {
  const parsed = reserveRewardHoldInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid reward reservation input",
      ),
    };
  }

  const getMember = deps?.requireMember ?? requireMember;
  const getClient = deps?.createClient ?? createClient;
  const generateQr = deps?.generateQrDataUrl ?? defaultGenerateQrDataUrl;

  const ctx = await getMember();
  if (ctx.membership.status !== "active") {
    return {
      ok: false,
      error: unauthorizedError("Active membership required to reserve a reward."),
    };
  }

  const supabase = await getClient();
  const { data, error } = await supabase.rpc("reserve_reward_hold", {
    p_reward_id: parsed.data.rewardId,
    p_idempotency_key: parsed.data.idempotencyKey,
  });

  if (error) {
    return { ok: false, error: mapLoyaltyError(error) };
  }

  if (!isPlainRecord(data) || typeof data.hold_id !== "number") {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Invalid reward hold response from server.",
      },
    };
  }

  const idempotentReplay = data.idempotent_replay === true;
  const rawToken = typeof data.token === "string" ? data.token : null;
  let qrDataUrl: string | null = null;

  // Encode ONLY the opaque `frog_r_...` token, never PII, and do not regenerate on replay.
  if (!idempotentReplay && rawToken && rawToken.startsWith("frog_r_")) {
    qrDataUrl = await generateQr(rawToken);
  }

  return {
    ok: true,
    data: {
      holdId: data.hold_id,
      status: typeof data.status === "string" ? data.status : "reserved",
      expiresAt: typeof data.expires_at === "string" ? data.expires_at : "",
      pointsReserved:
        typeof data.points_reserved === "number" ? data.points_reserved : 0,
      discountCentimes:
        typeof data.discount_centimes === "number" ? data.discount_centimes : 0,
      minSpendCentimes:
        typeof data.min_spend_centimes === "number"
          ? data.min_spend_centimes
          : 0,
      eligibleScopes: Array.isArray(data.eligible_scopes)
        ? data.eligible_scopes.filter(
            (scope): scope is string => typeof scope === "string",
          )
        : [],
      idempotentReplay,
      qrDataUrl,
    },
  };
}

/**
 * Releases an active reward hold belonging to the authenticated member.
 */
export async function releaseRewardHoldForMember(
  input: ReleaseRewardHoldInput,
  deps?: LoyaltyServerDeps,
): Promise<LoyaltyActionResult<ReleaseRewardHoldResult>> {
  const parsed = releaseRewardHoldInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid release hold input",
      ),
    };
  }

  const getMember = deps?.requireMember ?? requireMember;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getMember();
  if (ctx.membership.status !== "active") {
    return {
      ok: false,
      error: unauthorizedError("Active membership required to release a hold."),
    };
  }

  const supabase = await getClient();
  const { data, error } = await supabase.rpc("release_reward_hold", {
    p_hold_id: parsed.data.holdId,
  });

  if (error) {
    return { ok: false, error: mapLoyaltyError(error) };
  }

  if (!isPlainRecord(data) || typeof data.hold_id !== "number") {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Invalid release hold response from server.",
      },
    };
  }

  return {
    ok: true,
    data: {
      holdId: data.hold_id,
      status: typeof data.status === "string" ? data.status : "released",
    },
  };
}

/**
 * Records a verified paid sale and optional hold consumption for authorized store staff.
 */
export async function recordVerifiedSaleForStaff(
  input: RecordVerifiedSaleInput,
  deps?: LoyaltyServerDeps,
): Promise<LoyaltyActionResult<RecordVerifiedSaleResult>> {
  const parsed = recordVerifiedSaleInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid sale input",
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
        "Staff role for the target store is required to record a sale.",
      ),
    };
  }

  const supabase = await getClient();
  const { data, error } = await supabase.rpc("record_verified_sale", {
    p_store_id: parsed.data.storeId,
    p_membership_id: parsed.data.membershipId,
    p_external_receipt_id: parsed.data.externalReceiptId,
    p_eligible_cafe_centimes: parsed.data.eligibleCafeCentimes,
    p_eligible_merch_centimes: parsed.data.eligibleMerchCentimes,
    p_non_eligible_centimes: parsed.data.nonEligibleCentimes,
    p_redemption_hold_id: parsed.data.redemptionHoldId ?? undefined,
    p_source: parsed.data.source,
    p_idempotency_key: parsed.data.idempotencyKey,
  });

  if (error) {
    return { ok: false, error: mapLoyaltyError(error) };
  }

  if (!isPlainRecord(data) || typeof data.sale_id !== "number") {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Invalid sale response from server.",
      },
    };
  }

  return {
    ok: true,
    data: {
      saleId: data.sale_id,
      pointsEarned:
        typeof data.points_earned === "number" ? data.points_earned : 0,
      pointsRedeemed:
        typeof data.points_redeemed === "number" ? data.points_redeemed : 0,
      discountCentimes:
        typeof data.discount_centimes === "number" ? data.discount_centimes : 0,
      netPaidCentimes:
        typeof data.net_paid_centimes === "number" ? data.net_paid_centimes : 0,
      balanceAfter:
        typeof data.balance_after === "number" ? data.balance_after : 0,
      carryAfterCentimes:
        typeof data.carry_after_centimes === "number"
          ? data.carry_after_centimes
          : 0,
      idempotentReplay: data.idempotent_replay === true,
    },
  };
}

/**
 * Processes a partial or full sale refund for an authorized manager or admin.
 */
export async function processSaleRefundForManager(
  input: ProcessSaleRefundInput,
  deps?: LoyaltyServerDeps,
): Promise<LoyaltyActionResult<ProcessSaleRefundResult>> {
  const parsed = processSaleRefundInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid refund input",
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
        "Manager or Admin role is required to process refunds.",
      ),
    };
  }

  const supabase = await getClient();
  const { data, error } = await supabase.rpc("process_sale_refund", {
    p_sale_id: parsed.data.saleId,
    p_refunded_centimes: parsed.data.refundedCentimes,
    p_reason: parsed.data.reason,
    p_idempotency_key: parsed.data.idempotencyKey,
    p_restore_redeemed_points: parsed.data.restoreRedeemedPoints,
    p_external_refund_ref: parsed.data.externalRefundRef ?? undefined,
  });

  if (error) {
    return { ok: false, error: mapLoyaltyError(error) };
  }

  if (!isPlainRecord(data) || typeof data.refund_id !== "number") {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Invalid refund response from server.",
      },
    };
  }

  return {
    ok: true,
    data: {
      refundId: data.refund_id,
      saleStatus:
        typeof data.sale_status === "string" ? data.sale_status : "refunded",
      pointsReversed:
        typeof data.points_reversed === "number" ? data.points_reversed : 0,
      pointsRestored:
        typeof data.points_restored === "number" ? data.points_restored : 0,
      debtPointsAdded:
        typeof data.debt_points_added === "number" ? data.debt_points_added : 0,
      balanceAfter:
        typeof data.balance_after === "number" ? data.balance_after : null,
      carryAfterCentimes:
        typeof data.carry_after_centimes === "number"
          ? data.carry_after_centimes
          : null,
      idempotentReplay: data.idempotent_replay === true,
    },
  };
}
