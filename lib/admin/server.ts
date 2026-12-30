import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import {
  requireStaffRole,
  type MemberContext,
  type StaffRoleName,
} from "@/lib/auth/session";
import { CASA_TIMEZONE } from "@/lib/format";
import {
  DRAFT_LOYALTY_RULE_D004,
  mapLoyaltyRuleRow,
  mapRewardRow,
} from "@/lib/loyalty/rules";
import type { LoyaltyRuleConfig, RewardConfig } from "@/lib/loyalty/schemas";
import { normalizeMoroccanPhone } from "@/lib/phone-ma";
import type { Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import {
  adminCreateStaffUserInputSchema,
  adminExportCndpInputSchema,
  adminMemberLedgerInputSchema,
  adminSetStaffRoleInputSchema,
  adminUpsertEventInputSchema,
  type AdminCreateStaffUserInput,
  type AdminEventStatus,
  type AdminExportCndpInput,
  type AdminMemberLedgerInput,
  type AdminSetStaffRoleInput,
  type AdminStaffRole,
  type AdminUpsertEventInput,
} from "./schemas";

export type AdminSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type AdminErrorCode =
  | "unauthorized"
  | "conflict"
  | "business_rule"
  | "not_found"
  | "validation"
  | "unknown";

export interface MappedAdminError {
  code: AdminErrorCode;
  message: string;
  sqlstate?: string;
}

export type AdminActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: MappedAdminError };

export interface AdminOverviewKpis {
  totalMembers: number;
  activeMembers: number;
  completedSalesCount: number;
  netSalesCentimes: number;
  totalPointsEarned: number;
  totalPointsRedeemed: number;
  unreconciledManualSalesCount: number;
  publishedEventsCount: number;
}

export interface ComputeAdminOverviewKpisInput {
  membersCount: number;
  activeMembersCount: number;
  sales: ReadonlyArray<{
    status: string;
    netPaidCentimes: number;
  }>;
  ledgerEntries: ReadonlyArray<{
    entryType: string;
    pointsDelta: number;
  }>;
  unreconciledManualSalesCount: number;
  publishedEventsCount: number;
}

export interface AdminOverviewSnapshot {
  actorRole: StaffRoleName;
  isAdmin: boolean;
  kpis: AdminOverviewKpis;
}

export interface AdminDailySeriesPoint {
  dateKey: string;
  netSalesCentimes: number;
  pointsEarned: number;
  pointsRedeemed: number;
  salesCount: number;
  isToday: boolean;
}

export interface AdminOverviewRecentSale {
  id: number;
  membershipId: number;
  memberCode: string;
  memberFullName: string;
  externalReceiptId: string;
  source: string;
  status: string;
  netPaidCentimes: number;
  pointsEarned: number;
  pointsRedeemed: number;
  createdAt: string;
}

export interface AdminOverviewRichData {
  dailySeries: AdminDailySeriesPoint[];
  recentSales: AdminOverviewRecentSale[];
  upcomingEvents: AdminEventRow[];
  effectiveRule: LoyaltyRuleConfig;
  rewards: RewardConfig[];
}

export interface AdminMemberLedgerEntry {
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

export interface AdminMembersDeskExtras {
  rewards: RewardConfig[];
  effectiveRule: LoyaltyRuleConfig;
  initialLedger: AdminMemberLedgerEntry[];
}

export interface AdminMemberRow {
  userId: string;
  membershipId: number;
  memberCode: string;
  fullName: string;
  maskedPhone: string | null;
  preferredLocale: string;
  status: string;
  tierLabel: string;
  pointsAvailable: number;
  pointsHeld: number;
  lifetimePointsEarned: number;
  spendCarryCentimes: number;
  negativeDebtPoints: number;
  joinedAt: string;
}

export interface AdminMembersSnapshot {
  actorRole: StaffRoleName;
  isAdmin: boolean;
  members: AdminMemberRow[];
}

export interface AdminAuditEventRow {
  id: number;
  actorId: string | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  storeId: number | null;
  reason: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminSaleRow {
  id: number;
  storeId: number;
  membershipId: number;
  externalReceiptId: string;
  source: string;
  status: string;
  grossCentimes: number;
  discountCentimes: number;
  netPaidCentimes: number;
  pointsEarned: number;
  pointsRedeemed: number;
  reconciledAt: string | null;
  createdAt: string;
}

export interface AdminAuditSnapshot {
  actorRole: StaffRoleName;
  isAdmin: boolean;
  auditEvents: AdminAuditEventRow[];
  unreconciledManualSales: AdminSaleRow[];
  refundableSales: AdminSaleRow[];
}

export interface AdminEventRow {
  id: number;
  storeId: number;
  slug: string;
  titleFr: string;
  titleEn: string;
  descriptionFr: string;
  descriptionEn: string;
  startsAt: string;
  endsAt: string;
  capacity: number;
  confirmedCount: number;
  priceCentimes: number;
  status: string;
  imagePath: string | null;
  createdAt: string;
}

export interface AdminEventsSnapshot {
  actorRole: StaffRoleName;
  isAdmin: boolean;
  events: AdminEventRow[];
  stores: AdminStoreRow[];
}

export interface AdminStaffRoleRow {
  id: number;
  userId: string;
  fullName: string;
  storeId: number | null;
  role: StaffRoleName;
  isActive: boolean;
  grantedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminRuleVersionRow {
  id: number;
  versionNumber: number;
  status: string;
  spendStepCentimes: number;
  pointsPerStep: number;
  carryRemainder: boolean;
  maxRewardsPerSale: number;
  allowStacking: boolean;
  pointsExpiryMonths: number | null;
  notes: string | null;
  activatedAt: string | null;
  createdAt: string;
}

export interface AdminRewardRow {
  id: number;
  code: string;
  titleFr: string;
  titleEn: string;
  pointsCost: number;
  discountCentimes: number;
  minEligibleSpendCentimes: number;
  eligibleScopes: string[];
  isActive: boolean;
  isDraft: boolean;
  sortOrder: number;
}

export interface AdminStoreRow {
  id: number;
  slug: string;
  name: string;
  city: string;
  timezone: string;
  isActive: boolean;
}

export interface AdminDirectoryUserRow {
  userId: string;
  fullName: string;
  memberCode: string | null;
  maskedPhone: string | null;
  activeRoles: StaffRoleName[];
}

export interface AdminGovernanceSnapshot {
  actorRole: StaffRoleName;
  isAdmin: boolean;
  staffRoles: AdminStaffRoleRow[];
  directoryUsers: AdminDirectoryUserRow[];
  loyaltyRuleVersions: AdminRuleVersionRow[];
  rewards: AdminRewardRow[];
  stores: AdminStoreRow[];
}

export interface AdminCreateStaffUserResult {
  userId: string;
  fullName: string;
  role: AdminStaffRole;
  storeId: number | null;
  emailConfirmationPending: boolean;
}

export interface AdminCreateStaffUserDeps extends AdminServerDeps {
  signUpUser?: (params: {
    email: string;
    password: string;
    fullName: string;
    phone: string | null;
  }) => Promise<{
    userId: string | null;
    alreadyExists: boolean;
    emailConfirmationPending: boolean;
    errorMessage: string | null;
  }>;
}

export interface AdminSetStaffRoleResult {
  id: number;
  userId: string;
  storeId: number | null;
  role: AdminStaffRole;
  isActive: boolean;
  grantedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCndpExportResult {
  exportedAt: string;
  profile: Record<string, unknown>;
  consents: Record<string, unknown>[];
  membership: Record<string, unknown> | null;
  loyaltyAccount: Record<string, unknown> | null;
  sales: Record<string, unknown>[];
  loyaltyLedger: Record<string, unknown>[];
  eventReservations: Record<string, unknown>[];
}

export interface AdminServerDeps {
  createClient?: () => Promise<AdminSupabaseClient>;
  requireStaffRole?: (
    allowedRoles: readonly StaffRoleName[],
    storeId?: number,
  ) => Promise<MemberContext>;
}

/**
 * Local typed RPC interface for the Phase 13 admin governance RPCs until
 * the local migration is applied and regenerated into `database.types.ts`.
 */
interface AdminGovernanceRpcClient {
  rpc(
    fn: "admin_set_staff_role",
    args: {
      p_user_id: string;
      p_store_id: number | null;
      p_role: AdminStaffRole;
      p_is_active: boolean;
      p_reason: string;
    },
  ): Promise<{ data: unknown; error: unknown }>;
  rpc(
    fn: "admin_export_member_cndp_data",
    args: {
      p_user_id: string;
      p_reason: string;
    },
  ): Promise<{ data: unknown; error: unknown }>;
  rpc(
    fn: "admin_upsert_event",
    args: {
      p_id: number | null;
      p_store_id: number;
      p_slug: string;
      p_title_fr: string;
      p_title_en: string;
      p_description_fr: string;
      p_description_en: string;
      p_starts_at: string;
      p_ends_at: string;
      p_capacity: number;
      p_price_centimes: number;
      p_status: AdminEventStatus;
      p_reason: string | null;
      p_image_path: string | null;
    },
  ): Promise<{ data: unknown; error: unknown }>;
}

const SQLSTATE_MAP: Record<string, { code: AdminErrorCode; message: string }> =
  {
    "42501": {
      code: "unauthorized",
      message: "You are not authorized to perform this administration action.",
    },
    "23505": {
      code: "conflict",
      message: "This administration request conflicts with an existing record.",
    },
    P0001: {
      code: "business_rule",
      message:
        "This administration action violates a governance or anti-lockout rule.",
    },
    P0002: {
      code: "not_found",
      message: "The requested administration record could not be found.",
    },
    "22023": {
      code: "validation",
      message: "The submitted administration parameters are invalid.",
    },
  };

/**
 * Maps PostgreSQL/PostgREST error codes to sanitized domain error categories
 * without ever leaking raw SQL, schema, or constraint details.
 */
export function mapAdminError(error: unknown): MappedAdminError {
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
        message: "An unexpected administration error occurred.",
        sqlstate,
      };
    }
  }

  return {
    code: "unknown",
    message: "An unexpected administration error occurred.",
  };
}

function validationError(message: string): MappedAdminError {
  return {
    code: "validation",
    message,
    sqlstate: "22023",
  };
}

function unauthorizedError(message: string): MappedAdminError {
  return {
    code: "unauthorized",
    message,
    sqlstate: "42501",
  };
}

function hasManagerOrAdminRole(
  staffRoles: readonly Tables<"staff_roles">[],
): boolean {
  return staffRoles.some(
    (sr) => sr.is_active && (sr.role === "manager" || sr.role === "admin"),
  );
}

function hasAdminRole(staffRoles: readonly Tables<"staff_roles">[]): boolean {
  return staffRoles.some((sr) => sr.is_active && sr.role === "admin");
}

function resolveHighestAdminRole(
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

function toRecordArray(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(isPlainRecord);
}

function toStaffRoleName(raw: unknown): StaffRoleName {
  if (raw === "admin" || raw === "manager" || raw === "barista") {
    return raw;
  }
  return "barista";
}

function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) {
    return null;
  }
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) {
    return "***";
  }
  return `***${digits.slice(-4)}`;
}

function mapSaleRow(
  row: Pick<
    Tables<"sales">,
    | "id"
    | "store_id"
    | "membership_id"
    | "external_receipt_id"
    | "source"
    | "status"
    | "gross_centimes"
    | "discount_centimes"
    | "net_paid_centimes"
    | "points_earned"
    | "points_redeemed"
    | "reconciled_at"
    | "created_at"
  >,
): AdminSaleRow {
  return {
    id: row.id,
    storeId: row.store_id,
    membershipId: row.membership_id,
    externalReceiptId: row.external_receipt_id,
    source: row.source,
    status: row.status,
    grossCentimes: row.gross_centimes,
    discountCentimes: row.discount_centimes,
    netPaidCentimes: row.net_paid_centimes,
    pointsEarned: row.points_earned,
    pointsRedeemed: row.points_redeemed,
    reconciledAt: row.reconciled_at,
    createdAt: row.created_at,
  };
}

/**
 * Pure KPI aggregator strictly derived from database records (zero fabricated metrics).
 * Ignores `voided` and fully `refunded` sales when summing net sales and completed counts.
 */
export function computeAdminOverviewKpis(
  input: ComputeAdminOverviewKpisInput,
): AdminOverviewKpis {
  let completedSalesCount = 0;
  let netSalesCentimes = 0;

  for (const sale of input.sales) {
    if (sale.status === "voided" || sale.status === "refunded") {
      continue;
    }
    completedSalesCount += 1;
    netSalesCentimes += Math.trunc(sale.netPaidCentimes);
  }

  let totalPointsEarned = 0;
  let totalPointsRedeemed = 0;

  for (const entry of input.ledgerEntries) {
    if (entry.entryType === "earn" && entry.pointsDelta > 0) {
      totalPointsEarned += Math.trunc(entry.pointsDelta);
    } else if (entry.entryType === "redeem" && entry.pointsDelta < 0) {
      totalPointsRedeemed += Math.abs(Math.trunc(entry.pointsDelta));
    }
  }

  return {
    totalMembers: Math.max(0, Math.trunc(input.membersCount)),
    activeMembers: Math.max(0, Math.trunc(input.activeMembersCount)),
    completedSalesCount,
    netSalesCentimes,
    totalPointsEarned,
    totalPointsRedeemed,
    unreconciledManualSalesCount: Math.max(
      0,
      Math.trunc(input.unreconciledManualSalesCount),
    ),
    publishedEventsCount: Math.max(0, Math.trunc(input.publishedEventsCount)),
  };
}

function formatCasablancaIsoDateKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CASA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function buildCasablanca7DayWindow(now = new Date()): {
  series: AdminDailySeriesPoint[];
  byKey: Map<string, AdminDailySeriesPoint>;
  querySinceIso: string;
} {
  const todayKey = formatCasablancaIsoDateKey(now);
  const [yStr, mStr, dStr] = todayKey.split("-");
  const y = Number.parseInt(yStr ?? "2026", 10);
  const m = Number.parseInt(mStr ?? "1", 10);
  const d = Number.parseInt(dStr ?? "1", 10);

  const series: AdminDailySeriesPoint[] = [];
  const byKey = new Map<string, AdminDailySeriesPoint>();

  for (let offset = 6; offset >= 0; offset -= 1) {
    const anchor = new Date(Date.UTC(y, m - 1, d - offset, 12, 0, 0));
    const dateKey = anchor.toISOString().slice(0, 10);
    const point: AdminDailySeriesPoint = {
      dateKey,
      netSalesCentimes: 0,
      pointsEarned: 0,
      pointsRedeemed: 0,
      salesCount: 0,
      isToday: offset === 0,
    };
    series.push(point);
    byKey.set(dateKey, point);
  }

  const querySinceIso = new Date(Date.UTC(y, m - 1, d - 7, 0, 0, 0)).toISOString();
  return { series, byKey, querySinceIso };
}

function pickEffectiveRule(
  rows: readonly Tables<"loyalty_rule_versions">[],
): LoyaltyRuleConfig {
  const active = rows.find((row) => row.status === "active");
  if (active) {
    return mapLoyaltyRuleRow(active);
  }
  const draft = rows.find((row) => row.status === "draft");
  if (draft) {
    return mapLoyaltyRuleRow(draft);
  }
  return DRAFT_LOYALTY_RULE_D004;
}

function mapAdminEventRow(
  row: Pick<
    Tables<"events">,
    | "id"
    | "store_id"
    | "slug"
    | "title_fr"
    | "title_en"
    | "description_fr"
    | "description_en"
    | "starts_at"
    | "ends_at"
    | "capacity"
    | "confirmed_count"
    | "price_centimes"
    | "status"
    | "image_path"
    | "created_at"
  >,
): AdminEventRow {
  return {
    id: row.id,
    storeId: row.store_id,
    slug: row.slug,
    titleFr: row.title_fr,
    titleEn: row.title_en,
    descriptionFr: row.description_fr,
    descriptionEn: row.description_en,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    capacity: row.capacity,
    confirmedCount: row.confirmed_count,
    priceCentimes: row.price_centimes,
    status: row.status,
    imagePath: row.image_path ?? null,
    createdAt: row.created_at,
  };
}

/**
 * Loads strictly ledger- and table-backed KPIs for `/admin`.
 * Restricted to `manager` and `admin`.
 */
export async function getAdminOverviewSnapshot(
  deps?: AdminServerDeps,
): Promise<AdminOverviewSnapshot> {
  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(["manager", "admin"]);
  if (!hasManagerOrAdminRole(ctx.staffRoles)) {
    throw new Error("Manager or Admin role required");
  }

  const actorRole = resolveHighestAdminRole(ctx.staffRoles);
  const isAdmin = hasAdminRole(ctx.staffRoles);
  const supabase = await getClient();

  const [membershipsRes, salesRes, ledgerRes, eventsRes] = await Promise.all([
    supabase.from("memberships").select("id, status"),
    supabase
      .from("sales")
      .select("status, net_paid_centimes, source, reconciled_at"),
    supabase.from("loyalty_ledger").select("entry_type, points_delta"),
    supabase.from("events").select("id, status").eq("status", "published"),
  ]);

  if (
    membershipsRes.error ||
    salesRes.error ||
    ledgerRes.error ||
    eventsRes.error
  ) {
    throw new Error("Unable to load admin overview snapshot");
  }

  const memberships = membershipsRes.data ?? [];
  const salesRows = salesRes.data ?? [];
  const ledgerRows = ledgerRes.data ?? [];
  const publishedEvents = eventsRes.data ?? [];

  const membersCount = memberships.length;
  const activeMembersCount = memberships.filter(
    (m) => m.status === "active",
  ).length;
  const unreconciledManualSalesCount = salesRows.filter(
    (s) => s.source === "staff_manual" && s.reconciled_at === null,
  ).length;

  const kpis = computeAdminOverviewKpis({
    membersCount,
    activeMembersCount,
    sales: salesRows.map((row) => ({
      status: row.status,
      netPaidCentimes: row.net_paid_centimes,
    })),
    ledgerEntries: ledgerRows.map((row) => ({
      entryType: row.entry_type,
      pointsDelta: row.points_delta,
    })),
    unreconciledManualSalesCount,
    publishedEventsCount: publishedEvents.length,
  });

  return {
    actorRole,
    isAdmin,
    kpis,
  };
}

/**
 * Loads rich operational series, recent verified sales, upcoming sessions,
 * effective loyalty rule, and rewards for `/admin` (Stitch v2.1 overview).
 * Restricted to `manager` and `admin`.
 */
export async function getAdminOverviewRichData(
  deps?: AdminServerDeps,
): Promise<AdminOverviewRichData> {
  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(["manager", "admin"]);
  if (!hasManagerOrAdminRole(ctx.staffRoles)) {
    throw new Error("Manager or Admin role required");
  }

  const supabase = await getClient();
  const now = new Date();
  const nowIso = now.toISOString();
  const window7d = buildCasablanca7DayWindow(now);

  const [
    salesWindowRes,
    recentSalesRes,
    upcomingEventsRes,
    rulesRes,
    rewardsRes,
  ] = await Promise.all([
    supabase
      .from("sales")
      .select(
        "status, net_paid_centimes, points_earned, points_redeemed, created_at",
      )
      .gte("created_at", window7d.querySinceIso)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("sales")
      .select(
        "id, membership_id, external_receipt_id, source, status, net_paid_centimes, points_earned, points_redeemed, created_at, memberships(member_code, profiles(full_name))",
      )
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(10),
    supabase
      .from("events")
      .select(
        "id, store_id, slug, title_fr, title_en, description_fr, description_en, starts_at, ends_at, capacity, confirmed_count, price_centimes, status, image_path, created_at",
      )
      .gte("starts_at", nowIso)
      .order("starts_at", { ascending: true })
      .limit(6),
    supabase
      .from("loyalty_rule_versions")
      .select("*")
      .order("version_number", { ascending: false })
      .limit(10),
    supabase
      .from("rewards")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true })
      .limit(20),
  ]);

  if (
    salesWindowRes.error ||
    recentSalesRes.error ||
    upcomingEventsRes.error ||
    rulesRes.error ||
    rewardsRes.error
  ) {
    throw new Error("Unable to load admin overview analytics");
  }

  for (const row of salesWindowRes.data ?? []) {
    if (row.status === "voided" || row.status === "refunded") {
      continue;
    }
    const dayKey = formatCasablancaIsoDateKey(new Date(row.created_at));
    const bucket = window7d.byKey.get(dayKey);
    if (!bucket) {
      continue;
    }
    bucket.netSalesCentimes += Math.trunc(row.net_paid_centimes);
    bucket.pointsEarned += Math.max(0, Math.trunc(row.points_earned));
    bucket.pointsRedeemed += Math.max(0, Math.trunc(row.points_redeemed));
    bucket.salesCount += 1;
  }

  const recentSales: AdminOverviewRecentSale[] = (
    recentSalesRes.data ?? []
  ).map((row) => {
    const membershipRaw = Array.isArray(row.memberships)
      ? row.memberships[0]
      : row.memberships;
    const profileRaw = membershipRaw?.profiles
      ? Array.isArray(membershipRaw.profiles)
        ? membershipRaw.profiles[0]
        : membershipRaw.profiles
      : null;

    return {
      id: row.id,
      membershipId: row.membership_id,
      memberCode: membershipRaw?.member_code ?? `#${row.membership_id}`,
      memberFullName: profileRaw?.full_name ?? "FROG Member",
      externalReceiptId: row.external_receipt_id,
      source: row.source,
      status: row.status,
      netPaidCentimes: row.net_paid_centimes,
      pointsEarned: row.points_earned,
      pointsRedeemed: row.points_redeemed,
      createdAt: row.created_at,
    };
  });

  let eventRows = upcomingEventsRes.data ?? [];
  if (eventRows.length === 0) {
    const fallbackEventsRes = await supabase
      .from("events")
      .select(
        "id, store_id, slug, title_fr, title_en, description_fr, description_en, starts_at, ends_at, capacity, confirmed_count, price_centimes, status, image_path, created_at",
      )
      .order("starts_at", { ascending: false })
      .limit(6);

    if (!fallbackEventsRes.error && fallbackEventsRes.data) {
      eventRows = fallbackEventsRes.data;
    }
  }

  const effectiveRule = pickEffectiveRule(rulesRes.data ?? []);
  const rewards = (rewardsRes.data ?? []).map(mapRewardRow);

  return {
    dailySeries: window7d.series,
    recentSales,
    upcomingEvents: eventRows.map(mapAdminEventRow),
    effectiveRule,
    rewards,
  };
}

/**
 * Loads member profiles, memberships, and loyalty balances with minimal PII
 * (phone masked as `***XXXX`). Restricted to `manager` and `admin`.
 */
export async function getAdminMembersSnapshot(
  deps?: AdminServerDeps,
  options?: { query?: string },
): Promise<AdminMembersSnapshot> {
  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(["manager", "admin"]);
  if (!hasManagerOrAdminRole(ctx.staffRoles)) {
    throw new Error("Manager or Admin role required");
  }

  const actorRole = resolveHighestAdminRole(ctx.staffRoles);
  const isAdmin = hasAdminRole(ctx.staffRoles);
  const supabase = await getClient();

  const rawQuery = options?.query?.trim() ?? "";
  const sanitizedMemberCodePrefix = rawQuery.replace(/[^a-zA-Z0-9-]/g, "");

  let queryBuilder = supabase
    .from("memberships")
    .select(
      "id, user_id, member_code, status, tier_label, joined_at, profiles(full_name, phone, preferred_locale), loyalty_accounts(points_available, points_held, lifetime_points_earned, spend_carry_centimes, negative_debt_points)",
    );

  if (
    sanitizedMemberCodePrefix.length >= 2 &&
    /^frog-/i.test(sanitizedMemberCodePrefix)
  ) {
    queryBuilder = queryBuilder.ilike(
      "member_code",
      `%${sanitizedMemberCodePrefix}%`,
    );
  }

  const { data, error } = await queryBuilder
    .order("joined_at", { ascending: false })
    .limit(200);

  if (error) {
    throw new Error("Unable to load admin members snapshot");
  }

  const members: AdminMemberRow[] = (data ?? []).map((row) => {
    const profileRaw = Array.isArray(row.profiles)
      ? row.profiles[0]
      : row.profiles;
    const loyaltyRaw = Array.isArray(row.loyalty_accounts)
      ? row.loyalty_accounts[0]
      : row.loyalty_accounts;

    return {
      userId: row.user_id,
      membershipId: row.id,
      memberCode: row.member_code,
      fullName: profileRaw?.full_name ?? "FROG Member",
      maskedPhone: maskPhone(profileRaw?.phone),
      preferredLocale: profileRaw?.preferred_locale ?? "fr",
      status: row.status,
      tierLabel: row.tier_label,
      pointsAvailable: loyaltyRaw?.points_available ?? 0,
      pointsHeld: loyaltyRaw?.points_held ?? 0,
      lifetimePointsEarned: loyaltyRaw?.lifetime_points_earned ?? 0,
      spendCarryCentimes: loyaltyRaw?.spend_carry_centimes ?? 0,
      negativeDebtPoints: loyaltyRaw?.negative_debt_points ?? 0,
      joinedAt: row.joined_at,
    };
  });

  return {
    actorRole,
    isAdmin,
    members,
  };
}

/**
 * Loads bounded, minimal-projection `loyalty_ledger` audit entries for a given
 * membership ID (strictly excluding `actor_id`, `idempotency_key`, and PII).
 * Restricted to `manager` and `admin`.
 */
export async function getAdminMemberAuditLedger(
  input: AdminMemberLedgerInput,
  deps?: AdminServerDeps,
): Promise<AdminActionResult<AdminMemberLedgerEntry[]>> {
  const parsed = adminMemberLedgerInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid membership ID",
      ),
    };
  }

  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(["manager", "admin"]);
  if (!hasManagerOrAdminRole(ctx.staffRoles)) {
    return {
      ok: false,
      error: unauthorizedError(
        "Manager or Admin role is required to inspect member audit ledgers.",
      ),
    };
  }

  const supabase = await getClient();
  try {
    const { data, error } = await supabase
      .from("loyalty_ledger")
      .select(
        "id, entry_type, points_delta, balance_after, carry_after_centimes, rule_version_id, sale_id, refund_id, redemption_hold_id, reason, created_at",
      )
      .eq("membership_id", parsed.data.membershipId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(50);

    if (error) {
      return { ok: false, error: mapAdminError(error) };
    }

    const entries: AdminMemberLedgerEntry[] = (data ?? []).map((row) => ({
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
    }));

    return { ok: true, data: entries };
  } catch (error) {
    return { ok: false, error: mapAdminError(error) };
  }
}

/**
 * Loads real DB `rewards`, `effectiveRule`, and initial member audit ledger
 * for `/admin/members` Live Redemption Simulator and Transaction Audit Ledger.
 * Restricted to `manager` and `admin`.
 */
export async function getAdminMembersDeskExtras(
  initialMembershipId?: number | null,
  deps?: AdminServerDeps,
): Promise<AdminMembersDeskExtras> {
  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(["manager", "admin"]);
  if (!hasManagerOrAdminRole(ctx.staffRoles)) {
    throw new Error("Manager or Admin role required");
  }

  const supabase = await getClient();
  const hasInitialId =
    typeof initialMembershipId === "number" &&
    Number.isInteger(initialMembershipId) &&
    initialMembershipId > 0;

  const [rulesRes, rewardsRes, ledgerRes] = await Promise.all([
    supabase
      .from("loyalty_rule_versions")
      .select("*")
      .order("version_number", { ascending: false })
      .limit(10),
    supabase
      .from("rewards")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true })
      .limit(20),
    hasInitialId
      ? supabase
          .from("loyalty_ledger")
          .select(
            "id, entry_type, points_delta, balance_after, carry_after_centimes, rule_version_id, sale_id, refund_id, redemption_hold_id, reason, created_at",
          )
          .eq("membership_id", initialMembershipId)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (rulesRes.error || rewardsRes.error || ledgerRes.error) {
    throw new Error("Unable to load admin members desk extras");
  }

  const effectiveRule = pickEffectiveRule(rulesRes.data ?? []);
  const rewards = (rewardsRes.data ?? []).map(mapRewardRow);
  const initialLedger: AdminMemberLedgerEntry[] = (ledgerRes.data ?? []).map(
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

  return {
    rewards,
    effectiveRule,
    initialLedger,
  };
}

/**
 * Loads the latest 100 immutable `audit_events`, unreconciled `staff_manual` sales,
 * and the latest 25 refundable sales (`completed` / `partially_refunded`).
 * Restricted to `manager` and `admin`.
 */
export async function getAdminAuditSnapshot(
  deps?: AdminServerDeps,
): Promise<AdminAuditSnapshot> {
  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(["manager", "admin"]);
  if (!hasManagerOrAdminRole(ctx.staffRoles)) {
    throw new Error("Manager or Admin role required");
  }

  const actorRole = resolveHighestAdminRole(ctx.staffRoles);
  const isAdmin = hasAdminRole(ctx.staffRoles);
  const supabase = await getClient();

  const saleSelect =
    "id, store_id, membership_id, external_receipt_id, source, status, gross_centimes, discount_centimes, net_paid_centimes, points_earned, points_redeemed, reconciled_at, created_at";

  const [auditRes, unreconciledRes, refundableRes] = await Promise.all([
    supabase
      .from("audit_events")
      .select(
        "id, actor_id, actor_role, action, entity_type, entity_id, store_id, reason, metadata, created_at",
      )
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(100),
    supabase
      .from("sales")
      .select(saleSelect)
      .eq("source", "staff_manual")
      .is("reconciled_at", null)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(50),
    supabase
      .from("sales")
      .select(saleSelect)
      .in("status", ["completed", "partially_refunded"])
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(25),
  ]);

  if (auditRes.error || unreconciledRes.error || refundableRes.error) {
    throw new Error("Unable to load admin audit snapshot");
  }

  const auditEvents: AdminAuditEventRow[] = (auditRes.data ?? []).map(
    (row) => ({
      id: row.id,
      actorId: row.actor_id,
      actorRole: row.actor_role,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      storeId: row.store_id,
      reason: row.reason,
      metadata: isPlainRecord(row.metadata) ? row.metadata : {},
      createdAt: row.created_at,
    }),
  );

  return {
    actorRole,
    isAdmin,
    auditEvents,
    unreconciledManualSales: (unreconciledRes.data ?? []).map(mapSaleRow),
    refundableSales: (refundableRes.data ?? []).map(mapSaleRow),
  };
}

/**
 * Loads all events (`draft`, `published`, `cancelled`, `completed`).
 * Restricted to `manager` and `admin`.
 */
export async function getAdminEventsSnapshot(
  deps?: AdminServerDeps,
): Promise<AdminEventsSnapshot> {
  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(["manager", "admin"]);
  if (!hasManagerOrAdminRole(ctx.staffRoles)) {
    throw new Error("Manager or Admin role required");
  }

  const actorRole = resolveHighestAdminRole(ctx.staffRoles);
  const isAdmin = hasAdminRole(ctx.staffRoles);
  const supabase = await getClient();

  const [eventsRes, storesRes] = await Promise.all([
    supabase
      .from("events")
      .select(
        "id, store_id, slug, title_fr, title_en, description_fr, description_en, starts_at, ends_at, capacity, confirmed_count, price_centimes, status, image_path, created_at",
      )
      .order("starts_at", { ascending: false })
      .order("id", { ascending: false }),
    supabase
      .from("stores")
      .select("id, slug, name, city, timezone, is_active")
      .eq("is_active", true)
      .order("id", { ascending: true }),
  ]);

  if (eventsRes.error || storesRes.error) {
    throw new Error("Unable to load admin events snapshot");
  }

  const events: AdminEventRow[] = (eventsRes.data ?? []).map(mapAdminEventRow);
  const stores: AdminStoreRow[] = (storesRes.data ?? []).map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    city: row.city,
    timezone: row.timezone,
    isActive: row.is_active,
  }));

  return {
    actorRole,
    isAdmin,
    events,
    stores,
  };
}

/**
 * Loads admin governance data (`staff_roles` with profile names, read-only
 * `loyalty_rule_versions` without activating drafts, `rewards`, and `stores`).
 * Strictly restricted to `admin`.
 */
export async function getAdminGovernanceSnapshot(
  deps?: AdminServerDeps,
): Promise<AdminGovernanceSnapshot> {
  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(["admin"]);
  if (!hasAdminRole(ctx.staffRoles)) {
    throw new Error("Admin role required");
  }

  const supabase = await getClient();

  const [
    staffRolesRes,
    profilesRes,
    membershipsRes,
    rulesRes,
    rewardsRes,
    storesRes,
  ] = await Promise.all([
    supabase
      .from("staff_roles")
      .select(
        "id, user_id, store_id, role, is_active, granted_by, created_at, updated_at",
      )
      .order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, full_name, phone"),
    supabase.from("memberships").select("user_id, member_code"),
    supabase
      .from("loyalty_rule_versions")
      .select(
        "id, version_number, status, spend_step_centimes, points_per_step, carry_remainder, max_rewards_per_sale, allow_stacking, points_expiry_months, notes, activated_at, created_at",
      )
      .order("version_number", { ascending: false }),
    supabase
      .from("rewards")
      .select(
        "id, code, title_fr, title_en, points_cost, discount_centimes, min_eligible_spend_centimes, eligible_scopes, is_active, is_draft, sort_order",
      )
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("stores")
      .select("id, slug, name, city, timezone, is_active")
      .order("id", { ascending: true }),
  ]);

  if (
    staffRolesRes.error ||
    profilesRes.error ||
    membershipsRes.error ||
    rulesRes.error ||
    rewardsRes.error ||
    storesRes.error
  ) {
    throw new Error("Unable to load admin governance snapshot");
  }

  const profileNameById = new Map<string, string>();
  for (const profile of profilesRes.data ?? []) {
    profileNameById.set(profile.id, profile.full_name);
  }

  const memberCodeByUserId = new Map<string, string>();
  for (const membership of membershipsRes.data ?? []) {
    memberCodeByUserId.set(membership.user_id, membership.member_code);
  }

  const staffRoles: AdminStaffRoleRow[] = (staffRolesRes.data ?? []).map(
    (row) => ({
      id: row.id,
      userId: row.user_id,
      fullName: profileNameById.get(row.user_id) ?? "FROG Staff",
      storeId: row.store_id,
      role: toStaffRoleName(row.role),
      isActive: row.is_active,
      grantedBy: row.granted_by,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }),
  );

  const activeRolesByUserId = new Map<string, StaffRoleName[]>();
  for (const sr of staffRoles) {
    if (!sr.isActive) {
      continue;
    }
    const existing = activeRolesByUserId.get(sr.userId) ?? [];
    if (!existing.includes(sr.role)) {
      existing.push(sr.role);
    }
    activeRolesByUserId.set(sr.userId, existing);
  }

  const directoryUsers: AdminDirectoryUserRow[] = (profilesRes.data ?? [])
    .map((profile) => ({
      userId: profile.id,
      fullName: profile.full_name,
      memberCode: memberCodeByUserId.get(profile.id) ?? null,
      maskedPhone: maskPhone(profile.phone),
      activeRoles: activeRolesByUserId.get(profile.id) ?? [],
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  const loyaltyRuleVersions: AdminRuleVersionRow[] = (rulesRes.data ?? []).map(
    (row) => ({
      id: row.id,
      versionNumber: row.version_number,
      status: row.status,
      spendStepCentimes: row.spend_step_centimes,
      pointsPerStep: row.points_per_step,
      carryRemainder: row.carry_remainder,
      maxRewardsPerSale: row.max_rewards_per_sale,
      allowStacking: row.allow_stacking,
      pointsExpiryMonths: row.points_expiry_months,
      notes: row.notes,
      activatedAt: row.activated_at,
      createdAt: row.created_at,
    }),
  );

  const rewards: AdminRewardRow[] = (rewardsRes.data ?? []).map((row) => ({
    id: row.id,
    code: row.code,
    titleFr: row.title_fr,
    titleEn: row.title_en,
    pointsCost: row.points_cost,
    discountCentimes: row.discount_centimes,
    minEligibleSpendCentimes: row.min_eligible_spend_centimes,
    eligibleScopes: Array.isArray(row.eligible_scopes)
      ? [...row.eligible_scopes]
      : [],
    isActive: row.is_active,
    isDraft: row.is_draft,
    sortOrder: row.sort_order,
  }));

  const stores: AdminStoreRow[] = (storesRes.data ?? []).map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    city: row.city,
    timezone: row.timezone,
    isActive: row.is_active,
  }));

  return {
    actorRole: "admin",
    isAdmin: true,
    staffRoles,
    directoryUsers,
    loyaltyRuleVersions,
    rewards,
    stores,
  };
}

/**
 * Grants, updates, or deactivates a staff role via `admin_set_staff_role`.
 * Strictly restricted to `admin` with anti-lockout protection and immutable audit logging.
 */
export async function setStaffRoleForAdmin(
  input: AdminSetStaffRoleInput,
  deps?: AdminServerDeps,
): Promise<AdminActionResult<AdminSetStaffRoleResult>> {
  const parsed = adminSetStaffRoleInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid staff role input",
      ),
    };
  }

  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(["admin"]);
  if (!hasAdminRole(ctx.staffRoles)) {
    return {
      ok: false,
      error: unauthorizedError("Admin role is required to manage staff roles."),
    };
  }

  const supabase = await getClient();
  const rpcClient = supabase as unknown as AdminGovernanceRpcClient;
  const { data, error } = await rpcClient.rpc("admin_set_staff_role", {
    p_user_id: parsed.data.userId,
    p_store_id: parsed.data.storeId ?? null,
    p_role: parsed.data.role,
    p_is_active: parsed.data.isActive,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return { ok: false, error: mapAdminError(error) };
  }

  if (!isPlainRecord(data) || typeof data.id !== "number") {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Invalid staff role response from server.",
      },
    };
  }

  return {
    ok: true,
    data: {
      id: data.id,
      userId:
        typeof data.user_id === "string" ? data.user_id : parsed.data.userId,
      storeId: typeof data.store_id === "number" ? data.store_id : null,
      role: toStaffRoleName(data.role),
      isActive:
        typeof data.is_active === "boolean"
          ? data.is_active
          : parsed.data.isActive,
      grantedBy: typeof data.granted_by === "string" ? data.granted_by : null,
      createdAt: typeof data.created_at === "string" ? data.created_at : "",
      updatedAt: typeof data.updated_at === "string" ? data.updated_at : "",
    },
  };
}

/**
 * Exports a member's CNDP personal & loyalty data via `admin_export_member_cndp_data`
 * (strictly excluding `token_hash` and `auth.users` secrets, logged in `audit_events`).
 * Strictly restricted to `admin`.
 */
export async function exportMemberCndpDataForAdmin(
  input: AdminExportCndpInput,
  deps?: AdminServerDeps,
): Promise<AdminActionResult<AdminCndpExportResult>> {
  const parsed = adminExportCndpInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid CNDP export input",
      ),
    };
  }

  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(["admin"]);
  if (!hasAdminRole(ctx.staffRoles)) {
    return {
      ok: false,
      error: unauthorizedError(
        "Admin role is required to export member CNDP data.",
      ),
    };
  }

  const supabase = await getClient();
  const rpcClient = supabase as unknown as AdminGovernanceRpcClient;
  const { data, error } = await rpcClient.rpc("admin_export_member_cndp_data", {
    p_user_id: parsed.data.userId,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return { ok: false, error: mapAdminError(error) };
  }

  if (!isPlainRecord(data) || !isPlainRecord(data.profile)) {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Invalid CNDP export response from server.",
      },
    };
  }

  return {
    ok: true,
    data: {
      exportedAt:
        typeof data.exported_at === "string" ? data.exported_at : "",
      profile: data.profile,
      consents: toRecordArray(data.consents),
      membership: isPlainRecord(data.membership) ? data.membership : null,
      loyaltyAccount: isPlainRecord(data.loyalty_account)
        ? data.loyalty_account
        : null,
      sales: toRecordArray(data.sales),
      loyaltyLedger: toRecordArray(data.loyalty_ledger),
      eventReservations: toRecordArray(data.event_reservations),
    },
  };
}

/**
 * Creates or updates an event/workshop via `admin_upsert_event` with immutable
 * audit logging. Strictly restricted to `admin`.
 */
export async function upsertEventForAdmin(
  input: AdminUpsertEventInput,
  deps?: AdminServerDeps,
): Promise<AdminActionResult<AdminEventRow>> {
  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(["admin"]);
  if (!hasAdminRole(ctx.staffRoles)) {
    return {
      ok: false,
      error: unauthorizedError("Admin role is required to manage events."),
    };
  }

  const parsed = adminUpsertEventInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid event input",
      ),
    };
  }

  const supabase = await getClient();
  const rpcClient = supabase as unknown as AdminGovernanceRpcClient;

  let data: unknown;
  let error: unknown;
  try {
    const rpcRes = await rpcClient.rpc("admin_upsert_event", {
      p_id: parsed.data.id ?? null,
      p_store_id: parsed.data.storeId,
      p_slug: parsed.data.slug,
      p_title_fr: parsed.data.titleFr,
      p_title_en: parsed.data.titleEn,
      p_description_fr: parsed.data.descriptionFr,
      p_description_en: parsed.data.descriptionEn,
      p_starts_at: parsed.data.startsAt,
      p_ends_at: parsed.data.endsAt,
      p_capacity: parsed.data.capacity,
      p_price_centimes: parsed.data.priceCentimes,
      p_status: parsed.data.status,
      p_reason: parsed.data.reason ?? null,
      p_image_path: parsed.data.imagePath,
    });
    data = rpcRes.data;
    error = rpcRes.error;
  } catch (err) {
    return { ok: false, error: mapAdminError(err) };
  }

  if (error) {
    return { ok: false, error: mapAdminError(error) };
  }

  if (!isPlainRecord(data) || typeof data.id !== "number") {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Invalid event response from server.",
      },
    };
  }

  return {
    ok: true,
    data: {
      id: data.id,
      storeId:
        typeof data.store_id === "number" ? data.store_id : parsed.data.storeId,
      slug: typeof data.slug === "string" ? data.slug : parsed.data.slug,
      titleFr:
        typeof data.title_fr === "string" ? data.title_fr : parsed.data.titleFr,
      titleEn:
        typeof data.title_en === "string" ? data.title_en : parsed.data.titleEn,
      descriptionFr:
        typeof data.description_fr === "string"
          ? data.description_fr
          : parsed.data.descriptionFr,
      descriptionEn:
        typeof data.description_en === "string"
          ? data.description_en
          : parsed.data.descriptionEn,
      startsAt:
        typeof data.starts_at === "string"
          ? data.starts_at
          : parsed.data.startsAt,
      endsAt:
        typeof data.ends_at === "string" ? data.ends_at : parsed.data.endsAt,
      capacity:
        typeof data.capacity === "number" ? data.capacity : parsed.data.capacity,
      confirmedCount:
        typeof data.confirmed_count === "number" ? data.confirmed_count : 0,
      priceCentimes:
        typeof data.price_centimes === "number"
          ? data.price_centimes
          : parsed.data.priceCentimes,
      status:
        typeof data.status === "string" ? data.status : parsed.data.status,
      imagePath:
        typeof data.image_path === "string"
          ? data.image_path
          : data.image_path === null
            ? null
            : parsed.data.imagePath,
      createdAt: typeof data.created_at === "string" ? data.created_at : "",
    },
  };
}

/**
 * Creates a new staff account using an ephemeral publishable-key auth signup
 * (never touching the admin's session cookies and never using privileged keys),
 * then assigns the requested staff role via `admin_set_staff_role` with audit logging.
 * Strictly restricted to `admin`.
 */
export async function createStaffUserForAdmin(
  input: AdminCreateStaffUserInput,
  deps?: AdminCreateStaffUserDeps,
): Promise<AdminActionResult<AdminCreateStaffUserResult>> {
  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(["admin"]);
  if (!hasAdminRole(ctx.staffRoles)) {
    return {
      ok: false,
      error: unauthorizedError("Admin role is required to create staff users."),
    };
  }

  const parsed = adminCreateStaffUserInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid staff account input",
      ),
    };
  }

  const normalizedPhone = normalizeMoroccanPhone(parsed.data.phone);

  let signUpOutcome: {
    userId: string | null;
    alreadyExists: boolean;
    emailConfirmationPending: boolean;
    errorMessage: string | null;
  };

  try {
    if (deps?.signUpUser) {
      signUpOutcome = await deps.signUpUser({
        email: parsed.data.email,
        password: parsed.data.temporaryPassword,
        fullName: parsed.data.fullName,
        phone: normalizedPhone,
      });
    } else {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (!url || !publishableKey) {
        return {
          ok: false,
          error: {
            code: "unknown",
            message: "Authentication service is not configured.",
          },
        };
      }

      const ephemeralClient = createSupabaseJsClient(url, publishableKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });

      const { data, error } = await ephemeralClient.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.temporaryPassword,
        options: {
          data: {
            full_name: parsed.data.fullName,
            phone: normalizedPhone,
          },
        },
      });

      if (error) {
        const isConflict =
          error.code === "user_already_exists" ||
          /already\s+(?:registered|exists)/i.test(error.message ?? "");
        signUpOutcome = {
          userId: null,
          alreadyExists: isConflict,
          emailConfirmationPending: false,
          errorMessage: isConflict
            ? "An account with this email already exists"
            : "Unable to create staff account.",
        };
      } else {
        const identities = data.user?.identities;
        const alreadyExists =
          Array.isArray(identities) && identities.length === 0;
        signUpOutcome = {
          userId: data.user?.id ?? null,
          alreadyExists,
          emailConfirmationPending: !data.session,
          errorMessage: null,
        };
      }
    }
  } catch (err) {
    return { ok: false, error: mapAdminError(err) };
  }

  if (signUpOutcome.alreadyExists) {
    return {
      ok: false,
      error: {
        code: "conflict",
        message: "An account with this email already exists",
      },
    };
  }

  if (signUpOutcome.errorMessage || !signUpOutcome.userId) {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Unable to create staff account.",
      },
    };
  }

  const supabase = await getClient();
  const rpcClient = supabase as unknown as AdminGovernanceRpcClient;

  let roleError: unknown;
  try {
    const rpcRes = await rpcClient.rpc("admin_set_staff_role", {
      p_user_id: signUpOutcome.userId,
      p_store_id: parsed.data.storeId ?? null,
      p_role: parsed.data.role,
      p_is_active: true,
      p_reason: parsed.data.reason,
    });
    roleError = rpcRes.error;
  } catch (err) {
    return { ok: false, error: mapAdminError(err) };
  }

  if (roleError) {
    return { ok: false, error: mapAdminError(roleError) };
  }

  return {
    ok: true,
    data: {
      userId: signUpOutcome.userId,
      fullName: parsed.data.fullName,
      role: parsed.data.role,
      storeId: parsed.data.storeId ?? null,
      emailConfirmationPending: signUpOutcome.emailConfirmationPending,
    },
  };
}
