import { z } from "zod";
import {
  requireStaffRole,
  type MemberContext,
  type StaffRoleName,
} from "@/lib/auth/session";
import type { Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type AdminCatalogSupabaseClient = Awaited<
  ReturnType<typeof createClient>
>;

export const CATALOG_SCOPES = ["drink", "food", "merch"] as const;
export type CatalogScope = (typeof CATALOG_SCOPES)[number];

export const CATALOG_ITEM_STATUSES = [
  "draft",
  "published",
  "archived",
] as const;
export type CatalogItemStatus = (typeof CATALOG_ITEM_STATUSES)[number];

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const catalogScopeSchema = z.enum(CATALOG_SCOPES);
export const catalogItemStatusSchema = z.enum(CATALOG_ITEM_STATUSES);

export const adminCatalogCategoryInputSchema = z.object({
  id: z.number().int().positive().nullable().optional(),
  slug: z
    .string()
    .trim()
    .min(2, "Slug must be at least 2 characters")
    .max(80, "Slug must be at most 80 characters")
    .regex(SLUG_REGEX, "Slug must be lowercase kebab-case"),
  scope: catalogScopeSchema,
  nameFr: z
    .string()
    .trim()
    .min(1, "French category name is required")
    .max(120, "French category name must be at most 120 characters"),
  nameEn: z
    .string()
    .trim()
    .min(1, "English category name is required")
    .max(120, "English category name must be at most 120 characters"),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
  reason: z
    .string()
    .trim()
    .max(240, "Audit reason must be at most 240 characters")
    .nullable()
    .optional(),
});

export type AdminCatalogCategoryInput = z.input<
  typeof adminCatalogCategoryInputSchema
>;

export const adminCatalogItemInputSchema = z
  .object({
    id: z.number().int().positive().nullable().optional(),
    categoryId: z.number().int().positive(),
    slug: z
      .string()
      .trim()
      .min(2, "Slug must be at least 2 characters")
      .max(120, "Slug must be at most 120 characters")
      .regex(SLUG_REGEX, "Slug must be lowercase kebab-case"),
    scope: catalogScopeSchema,
    nameFr: z
      .string()
      .trim()
      .min(1, "French item name is required")
      .max(120, "French item name must be at most 120 characters"),
    nameEn: z
      .string()
      .trim()
      .min(1, "English item name is required")
      .max(120, "English item name must be at most 120 characters"),
    descriptionFr: z
      .string()
      .trim()
      .max(600, "French description must be at most 600 characters")
      .nullable()
      .optional(),
    descriptionEn: z
      .string()
      .trim()
      .max(600, "English description must be at most 600 characters")
      .nullable()
      .optional(),
    priceCentimes: z.number().int().positive().nullable(),
    status: catalogItemStatusSchema.default("draft"),
    isAvailable: z.boolean().default(true),
    isRewardEligible: z.boolean().default(true),
    isHouseSignature: z.boolean().default(false),
    tags: z
      .array(z.string().trim().min(1).max(40))
      .max(20, "At most 20 tags are allowed")
      .default([]),
    sortOrder: z.number().int().default(0),
    reason: z
      .string()
      .trim()
      .max(240, "Audit reason must be at most 240 characters")
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      !(
        data.status === "published" &&
        (data.priceCentimes === null || data.priceCentimes <= 0)
      ),
    {
      message: "Published items require a positive price in centimes (D006)",
      path: ["priceCentimes"],
    },
  );

export type AdminCatalogItemInput = z.input<typeof adminCatalogItemInputSchema>;

export const adminSetItemAvailabilityInputSchema = z.object({
  itemId: z.number().int().positive(),
  isAvailable: z.boolean(),
  reason: z
    .string()
    .trim()
    .max(240, "Audit reason must be at most 240 characters")
    .nullable()
    .optional(),
});

export type AdminSetItemAvailabilityInput = z.input<
  typeof adminSetItemAvailabilityInputSchema
>;

export type AdminCatalogErrorCode =
  | "unauthorized"
  | "conflict"
  | "business_rule"
  | "not_found"
  | "validation"
  | "unknown";

export interface MappedAdminCatalogError {
  code: AdminCatalogErrorCode;
  message: string;
  sqlstate?: string;
}

export type AdminCatalogActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: MappedAdminCatalogError };

export interface AdminCatalogCategory {
  id: number;
  slug: string;
  scope: CatalogScope;
  nameFr: string;
  nameEn: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCatalogItem {
  id: number;
  categoryId: number;
  slug: string;
  scope: CatalogScope;
  nameFr: string;
  nameEn: string;
  descriptionFr: string | null;
  descriptionEn: string | null;
  priceCentimes: number | null;
  status: CatalogItemStatus;
  isAvailable: boolean;
  isRewardEligible: boolean;
  isHouseSignature: boolean;
  tags: string[];
  imagePath: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCatalogModifier {
  id: number;
  groupCode: string;
  code: string;
  nameFr: string;
  nameEn: string;
  priceDeltaCentimes: number;
  isActive: boolean;
  isDraft: boolean;
  sortOrder: number;
}

export interface AdminCatalogSnapshot {
  categories: AdminCatalogCategory[];
  items: AdminCatalogItem[];
  modifiers: AdminCatalogModifier[];
}

export interface AdminSetItemAvailabilityResult {
  id: number;
  slug: string;
  isAvailable: boolean;
}

export interface AdminCatalogServerDeps {
  createClient?: () => Promise<AdminCatalogSupabaseClient>;
  requireStaffRole?: (
    allowedRoles: readonly StaffRoleName[],
    storeId?: number,
  ) => Promise<MemberContext>;
}

/**
 * Local typed RPC interface for the Phase 10 admin catalog RPCs until
 * the local migration is applied and regenerated into `database.types.ts`.
 */
interface AdminCatalogRpcClient {
  rpc(
    fn: "admin_upsert_catalog_category",
    args: {
      p_id?: number | null;
      p_slug: string;
      p_scope: CatalogScope;
      p_name_fr: string;
      p_name_en: string;
      p_sort_order: number;
      p_is_active: boolean;
      p_reason?: string | null;
    },
  ): Promise<{ data: unknown; error: unknown }>;
  rpc(
    fn: "admin_upsert_catalog_item",
    args: {
      p_id?: number | null;
      p_category_id: number;
      p_slug: string;
      p_scope: CatalogScope;
      p_name_fr: string;
      p_name_en: string;
      p_description_fr?: string | null;
      p_description_en?: string | null;
      p_price_centimes: number | null;
      p_status: CatalogItemStatus;
      p_is_available: boolean;
      p_is_reward_eligible: boolean;
      p_is_house_signature: boolean;
      p_tags: string[];
      p_sort_order: number;
      p_reason?: string | null;
    },
  ): Promise<{ data: unknown; error: unknown }>;
  rpc(
    fn: "admin_set_catalog_item_availability",
    args: {
      p_item_id: number;
      p_is_available: boolean;
      p_reason?: string | null;
    },
  ): Promise<{ data: unknown; error: unknown }>;
}

const SQLSTATE_MAP: Record<
  string,
  { code: AdminCatalogErrorCode; message: string }
> = {
  "42501": {
    code: "unauthorized",
    message: "Admin role is required to manage the catalog.",
  },
  "23505": {
    code: "conflict",
    message: "A catalog record with this slug already exists.",
  },
  P0001: {
    code: "business_rule",
    message:
      "Published catalog items require a positive price in centimes (D006).",
  },
  P0002: {
    code: "not_found",
    message: "The requested catalog record could not be found.",
  },
  "22023": {
    code: "validation",
    message: "The submitted catalog parameters are invalid.",
  },
};

export function mapAdminCatalogError(error: unknown): MappedAdminCatalogError {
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
        message: "An unexpected catalog administration error occurred.",
        sqlstate,
      };
    }
  }

  return {
    code: "unknown",
    message: "An unexpected catalog administration error occurred.",
  };
}

function validationError(message: string): MappedAdminCatalogError {
  return {
    code: "validation",
    message,
    sqlstate: "22023",
  };
}

function unauthorizedError(message: string): MappedAdminCatalogError {
  return {
    code: "unauthorized",
    message,
    sqlstate: "42501",
  };
}

export function hasAdminRole(
  staffRoles: readonly Tables<"staff_roles">[],
): boolean {
  return staffRoles.some((sr) => sr.is_active && sr.role === "admin");
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toCatalogScope(raw: unknown): CatalogScope {
  if (raw === "drink" || raw === "food" || raw === "merch") {
    return raw;
  }
  return "drink";
}

function toCatalogStatus(raw: unknown): CatalogItemStatus {
  if (raw === "draft" || raw === "published" || raw === "archived") {
    return raw;
  }
  return "draft";
}

function toStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.filter((item): item is string => typeof item === "string");
}

function mapCategoryRow(row: Tables<"catalog_categories">): AdminCatalogCategory {
  return {
    id: row.id,
    slug: row.slug,
    scope: toCatalogScope(row.scope),
    nameFr: row.name_fr,
    nameEn: row.name_en,
    sortOrder: row.sort_order,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapItemRow(row: Tables<"catalog_items">): AdminCatalogItem {
  return {
    id: row.id,
    categoryId: row.category_id,
    slug: row.slug,
    scope: toCatalogScope(row.scope),
    nameFr: row.name_fr,
    nameEn: row.name_en,
    descriptionFr: row.description_fr,
    descriptionEn: row.description_en,
    priceCentimes: row.price_centimes,
    status: toCatalogStatus(row.status),
    isAvailable: row.is_available,
    isRewardEligible: row.is_reward_eligible,
    isHouseSignature: row.is_house_signature,
    tags: Array.isArray(row.tags) ? [...row.tags] : [],
    imagePath: row.image_path,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapModifierRow(row: Tables<"catalog_modifiers">): AdminCatalogModifier {
  return {
    id: row.id,
    groupCode: row.group_code,
    code: row.code,
    nameFr: row.name_fr,
    nameEn: row.name_en,
    priceDeltaCentimes: row.price_delta_centimes,
    isActive: row.is_active,
    isDraft: row.is_draft,
    sortOrder: row.sort_order,
  };
}

/**
 * Loads the full catalog (including draft, archived, and unpriced items)
 * for the admin dashboard. Strictly restricted to the `admin` role.
 */
export async function getAdminCatalogSnapshot(
  deps?: AdminCatalogServerDeps,
): Promise<AdminCatalogSnapshot> {
  const getStaff = deps?.requireStaffRole ?? requireStaffRole;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getStaff(["admin"]);
  if (!hasAdminRole(ctx.staffRoles)) {
    throw new Error("Admin role required to inspect full catalog");
  }

  const supabase = await getClient();
  const [categoriesRes, itemsRes, modifiersRes] = await Promise.all([
    supabase
      .from("catalog_categories")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("catalog_items")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("catalog_modifiers")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
  ]);

  if (categoriesRes.error || itemsRes.error || modifiersRes.error) {
    throw new Error("Unable to load admin catalog snapshot");
  }

  return {
    categories: (categoriesRes.data ?? []).map(mapCategoryRow),
    items: (itemsRes.data ?? []).map(mapItemRow),
    modifiers: (modifiersRes.data ?? []).map(mapModifierRow),
  };
}

/**
 * Creates or updates a catalog category via `admin_upsert_catalog_category`.
 * Strictly restricted to `admin` role and logged in `audit_events`.
 */
export async function upsertCatalogCategoryForAdmin(
  input: AdminCatalogCategoryInput,
  deps?: AdminCatalogServerDeps,
): Promise<AdminCatalogActionResult<AdminCatalogCategory>> {
  const parsed = adminCatalogCategoryInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid catalog category input",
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
        "Admin role is required to create or update catalog categories.",
      ),
    };
  }

  const supabase = await getClient();
  const rpcClient = supabase as unknown as AdminCatalogRpcClient;
  const { data, error } = await rpcClient.rpc("admin_upsert_catalog_category", {
    p_id: parsed.data.id ?? null,
    p_slug: parsed.data.slug,
    p_scope: parsed.data.scope,
    p_name_fr: parsed.data.nameFr,
    p_name_en: parsed.data.nameEn,
    p_sort_order: parsed.data.sortOrder,
    p_is_active: parsed.data.isActive,
    p_reason: parsed.data.reason ?? null,
  });

  if (error) {
    return { ok: false, error: mapAdminCatalogError(error) };
  }

  if (!isPlainRecord(data) || typeof data.id !== "number") {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Invalid catalog category response from server.",
      },
    };
  }

  return {
    ok: true,
    data: {
      id: data.id,
      slug: typeof data.slug === "string" ? data.slug : parsed.data.slug,
      scope: toCatalogScope(data.scope),
      nameFr:
        typeof data.name_fr === "string" ? data.name_fr : parsed.data.nameFr,
      nameEn:
        typeof data.name_en === "string" ? data.name_en : parsed.data.nameEn,
      sortOrder:
        typeof data.sort_order === "number"
          ? data.sort_order
          : parsed.data.sortOrder,
      isActive:
        typeof data.is_active === "boolean"
          ? data.is_active
          : parsed.data.isActive,
      createdAt: typeof data.created_at === "string" ? data.created_at : "",
      updatedAt: typeof data.updated_at === "string" ? data.updated_at : "",
    },
  };
}

/**
 * Creates or updates a catalog item via `admin_upsert_catalog_item`, enforcing
 * D006 (published items require a positive integer price in centimes).
 * Strictly restricted to `admin` role and logged in `audit_events`.
 */
export async function upsertCatalogItemForAdmin(
  input: AdminCatalogItemInput,
  deps?: AdminCatalogServerDeps,
): Promise<AdminCatalogActionResult<AdminCatalogItem>> {
  const parsed = adminCatalogItemInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid catalog item input",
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
        "Admin role is required to create or update catalog items.",
      ),
    };
  }

  const supabase = await getClient();
  const rpcClient = supabase as unknown as AdminCatalogRpcClient;
  const { data, error } = await rpcClient.rpc("admin_upsert_catalog_item", {
    p_id: parsed.data.id ?? null,
    p_category_id: parsed.data.categoryId,
    p_slug: parsed.data.slug,
    p_scope: parsed.data.scope,
    p_name_fr: parsed.data.nameFr,
    p_name_en: parsed.data.nameEn,
    p_description_fr: parsed.data.descriptionFr ?? null,
    p_description_en: parsed.data.descriptionEn ?? null,
    p_price_centimes: parsed.data.priceCentimes,
    p_status: parsed.data.status,
    p_is_available: parsed.data.isAvailable,
    p_is_reward_eligible: parsed.data.isRewardEligible,
    p_is_house_signature: parsed.data.isHouseSignature,
    p_tags: parsed.data.tags,
    p_sort_order: parsed.data.sortOrder,
    p_reason: parsed.data.reason ?? null,
  });

  if (error) {
    return { ok: false, error: mapAdminCatalogError(error) };
  }

  if (!isPlainRecord(data) || typeof data.id !== "number") {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Invalid catalog item response from server.",
      },
    };
  }

  return {
    ok: true,
    data: {
      id: data.id,
      categoryId:
        typeof data.category_id === "number"
          ? data.category_id
          : parsed.data.categoryId,
      slug: typeof data.slug === "string" ? data.slug : parsed.data.slug,
      scope: toCatalogScope(data.scope),
      nameFr:
        typeof data.name_fr === "string" ? data.name_fr : parsed.data.nameFr,
      nameEn:
        typeof data.name_en === "string" ? data.name_en : parsed.data.nameEn,
      descriptionFr:
        typeof data.description_fr === "string" ? data.description_fr : null,
      descriptionEn:
        typeof data.description_en === "string" ? data.description_en : null,
      priceCentimes:
        typeof data.price_centimes === "number" ? data.price_centimes : null,
      status: toCatalogStatus(data.status),
      isAvailable:
        typeof data.is_available === "boolean"
          ? data.is_available
          : parsed.data.isAvailable,
      isRewardEligible:
        typeof data.is_reward_eligible === "boolean"
          ? data.is_reward_eligible
          : parsed.data.isRewardEligible,
      isHouseSignature:
        typeof data.is_house_signature === "boolean"
          ? data.is_house_signature
          : parsed.data.isHouseSignature,
      tags: toStringArray(data.tags),
      imagePath: typeof data.image_path === "string" ? data.image_path : null,
      sortOrder:
        typeof data.sort_order === "number"
          ? data.sort_order
          : parsed.data.sortOrder,
      createdAt: typeof data.created_at === "string" ? data.created_at : "",
      updatedAt: typeof data.updated_at === "string" ? data.updated_at : "",
    },
  };
}

/**
 * Toggles availability of a catalog item via `admin_set_catalog_item_availability`.
 * Strictly restricted to `admin` role and logged in `audit_events`.
 */
export async function setCatalogItemAvailabilityForAdmin(
  input: AdminSetItemAvailabilityInput,
  deps?: AdminCatalogServerDeps,
): Promise<AdminCatalogActionResult<AdminSetItemAvailabilityResult>> {
  const parsed = adminSetItemAvailabilityInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid availability input",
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
        "Admin role is required to update catalog item availability.",
      ),
    };
  }

  const supabase = await getClient();
  const rpcClient = supabase as unknown as AdminCatalogRpcClient;
  const { data, error } = await rpcClient.rpc(
    "admin_set_catalog_item_availability",
    {
      p_item_id: parsed.data.itemId,
      p_is_available: parsed.data.isAvailable,
      p_reason: parsed.data.reason ?? null,
    },
  );

  if (error) {
    return { ok: false, error: mapAdminCatalogError(error) };
  }

  if (!isPlainRecord(data) || typeof data.id !== "number") {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Invalid catalog availability response from server.",
      },
    };
  }

  return {
    ok: true,
    data: {
      id: data.id,
      slug: typeof data.slug === "string" ? data.slug : "",
      isAvailable:
        typeof data.is_available === "boolean"
          ? data.is_available
          : parsed.data.isAvailable,
    },
  };
}
