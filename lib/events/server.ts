import QRCode from "qrcode";
import {
  requireMember,
  requireStaffRole,
  type MemberContext,
  type StaffRoleName,
} from "@/lib/auth/session";
import type { Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { hasEnvVars } from "@/lib/utils";
import {
  cancelEventReservationInputSchema,
  checkInEventTicketInputSchema,
  reserveEventSpotInputSchema,
  type CancelEventReservationInput,
  type CheckInEventTicketInput,
  type ReserveEventSpotInput,
} from "./schemas";

export type EventSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type EventErrorCode =
  | "unauthorized"
  | "conflict"
  | "business_rule"
  | "not_found"
  | "validation"
  | "unknown";

export interface MappedEventError {
  code: EventErrorCode;
  message: string;
  sqlstate?: string;
}

export type EventActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: MappedEventError };

export interface EventServerDeps {
  createClient?: () => Promise<EventSupabaseClient>;
  requireMember?: () => Promise<MemberContext>;
  requireStaffRole?: (
    allowedRoles: readonly StaffRoleName[],
    storeId?: number,
  ) => Promise<MemberContext>;
  generateQrDataUrl?: (token: string) => Promise<string>;
}

export type EventPublicDbRow = Pick<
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
>;

export interface PublicEventSummary {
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
  remainingSeats: number;
  isFull: boolean;
  priceCentimes: number;
  status: "published";
  imagePath: string | null;
}

export interface MemberEventBookingSnapshot {
  reservationId: number;
  eventId: number;
  seats: number;
  status: string;
  paymentStatus: string;
  cancelledAt: string | null;
  createdAt: string;
  event: {
    id: number;
    storeId: number;
    slug: string;
    titleFr: string;
    titleEn: string;
    startsAt: string;
    endsAt: string;
    priceCentimes: number;
    status: string;
  } | null;
  ticket: {
    id: number;
    ticketCode: string;
    checkedInAt: string | null;
    createdAt: string;
  } | null;
}

export interface ReserveEventSpotResult {
  reservationId: number;
  status: string;
  ticketCode: string;
  idempotentReplay: boolean;
  qrDataUrl: string | null;
}

export interface CancelEventReservationResult {
  reservationId: number;
  status: string;
}

export interface CheckInEventTicketResult {
  ticketId: number;
  ticketCode: string;
  eventId: number;
  checkedInAt: string;
}

const SQLSTATE_MAP: Record<
  string,
  { code: EventErrorCode; message: string }
> = {
  "42501": {
    code: "unauthorized",
    message: "You are not authorized to perform this event operation.",
  },
  "23505": {
    code: "conflict",
    message:
      "This request conflicts with an existing reservation or idempotency key.",
  },
  P0001: {
    code: "business_rule",
    message:
      "This event operation cannot be completed due to capacity or ticket status rules.",
  },
  P0002: {
    code: "not_found",
    message: "The requested event, reservation, or ticket could not be found.",
  },
  "22023": {
    code: "validation",
    message: "The submitted event parameters are invalid.",
  },
};

/**
 * Maps PostgreSQL/PostgREST error codes to sanitized domain error categories
 * without leaking internal schema, constraint, or SQL details.
 */
export function mapEventError(error: unknown): MappedEventError {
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
        message: "An unexpected event error occurred.",
        sqlstate,
      };
    }
  }

  return {
    code: "unknown",
    message: "An unexpected event error occurred.",
  };
}

function validationError(message: string): MappedEventError {
  return {
    code: "validation",
    message,
    sqlstate: "22023",
  };
}

function unauthorizedError(message: string): MappedEventError {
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

function extractSingleRelation<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return value ?? null;
}

/**
 * Pure filter ensuring only strictly `published` events are exposed publicly
 * (excluding `draft`, `cancelled`, `completed`), with computed seat availability.
 */
export function filterPublishedEvents(
  rows: readonly EventPublicDbRow[],
): PublicEventSummary[] {
  const published: PublicEventSummary[] = [];

  for (const row of rows) {
    if (row.status !== "published") {
      continue;
    }

    const remainingSeats = Math.max(0, row.capacity - row.confirmed_count);
    const isFull = row.confirmed_count >= row.capacity;

    published.push({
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
      remainingSeats,
      isFull,
      priceCentimes: row.price_centimes,
      status: "published",
      imagePath: row.image_path,
    });
  }

  return published;
}

/**
 * Loads publicly visible events (`status === "published"` only), ordered by `starts_at ASC`.
 * Returns `[]` cleanly when Supabase env vars are absent, on Supabase error, or on network failure.
 */
export async function getPublicPublishedEvents(
  deps?: EventServerDeps,
): Promise<PublicEventSummary[]> {
  if (!hasEnvVars && !deps?.createClient) {
    return [];
  }

  try {
    const getClient = deps?.createClient ?? createClient;
    const supabase = await getClient();

    const { data, error } = await supabase
      .from("events")
      .select(
        "id, store_id, slug, title_fr, title_en, description_fr, description_en, starts_at, ends_at, capacity, confirmed_count, price_centimes, status, image_path",
      )
      .eq("status", "published")
      .order("starts_at", { ascending: true })
      .order("id", { ascending: true });

    if (error) {
      return [];
    }

    return filterPublishedEvents(data ?? []);
  } catch {
    return [];
  }
}

/**
 * Loads a single published event by slug (`status === "published"` only).
 * Returns `null` if not found, non-published, when Supabase env vars are absent,
 * or on Supabase/network failure so `/events/[slug]` renders a clean `notFound()`.
 */
export async function getPublicEventBySlug(
  slug: string,
  deps?: EventServerDeps,
): Promise<PublicEventSummary | null> {
  const cleanSlug = slug.trim();
  if (!cleanSlug) {
    return null;
  }

  if (!hasEnvVars && !deps?.createClient) {
    return null;
  }

  try {
    const getClient = deps?.createClient ?? createClient;
    const supabase = await getClient();

    const { data, error } = await supabase
      .from("events")
      .select(
        "id, store_id, slug, title_fr, title_en, description_fr, description_en, starts_at, ends_at, capacity, confirmed_count, price_centimes, status, image_path",
      )
      .eq("slug", cleanSlug)
      .eq("status", "published")
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    const filtered = filterPublishedEvents([data]);
    return filtered[0] ?? null;
  } catch {
    return null;
  }
}

/**
 * Loads the authenticated member's event reservations joined with event metadata
 * and ticket metadata (strictly excluding `token_hash`), ordered by `created_at DESC`.
 */
export async function getMemberBookingsSnapshot(
  deps?: EventServerDeps,
): Promise<MemberEventBookingSnapshot[]> {
  const getMember = deps?.requireMember ?? requireMember;
  const getClient = deps?.createClient ?? createClient;

  const ctx = await getMember();
  const supabase = await getClient();

  const { data, error } = await supabase
    .from("event_reservations")
    .select(
      "id, event_id, seats, status, payment_status, cancelled_at, created_at, events(id, store_id, slug, title_fr, title_en, starts_at, ends_at, price_centimes, status), event_tickets(id, ticket_code, checked_in_at, created_at)",
    )
    .eq("membership_id", ctx.membership.id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  if (error) {
    throw new Error("Unable to load member event bookings");
  }

  return (data ?? []).map((row) => {
    const joinedEvent = extractSingleRelation(row.events);
    const joinedTicket = extractSingleRelation(row.event_tickets);

    return {
      reservationId: row.id,
      eventId: row.event_id,
      seats: row.seats,
      status: row.status,
      paymentStatus: row.payment_status,
      cancelledAt: row.cancelled_at,
      createdAt: row.created_at,
      event: joinedEvent
        ? {
            id: joinedEvent.id,
            storeId: joinedEvent.store_id,
            slug: joinedEvent.slug,
            titleFr: joinedEvent.title_fr,
            titleEn: joinedEvent.title_en,
            startsAt: joinedEvent.starts_at,
            endsAt: joinedEvent.ends_at,
            priceCentimes: joinedEvent.price_centimes,
            status: joinedEvent.status,
          }
        : null,
      ticket: joinedTicket
        ? {
            id: joinedTicket.id,
            ticketCode: joinedTicket.ticket_code,
            checkedInAt: joinedTicket.checked_in_at,
            createdAt: joinedTicket.created_at,
          }
        : null,
    };
  });
}

/**
 * Reserves an atomic workshop/event seat for the authenticated active member.
 * Generates a zero-PII opaque QR data URL ONLY on fresh issuance (`!idempotentReplay`
 * and `ticket_token` starting with `frog_t_`).
 */
export async function reserveEventSpotForMember(
  input: ReserveEventSpotInput,
  deps?: EventServerDeps,
): Promise<EventActionResult<ReserveEventSpotResult>> {
  const parsed = reserveEventSpotInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid event reservation input",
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
      error: unauthorizedError(
        "Active membership required to reserve an event spot.",
      ),
    };
  }

  const supabase = await getClient();
  const { data, error } = await supabase.rpc("reserve_event_spot", {
    p_event_id: parsed.data.eventId,
    p_idempotency_key: parsed.data.idempotencyKey,
  });

  if (error) {
    return { ok: false, error: mapEventError(error) };
  }

  if (!isPlainRecord(data) || typeof data.reservation_id !== "number") {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Invalid event reservation response from server.",
      },
    };
  }

  const idempotentReplay = data.idempotent_replay === true;
  const rawToken =
    typeof data.ticket_token === "string" ? data.ticket_token : null;
  let qrDataUrl: string | null = null;

  // Encode ONLY the opaque `frog_t_...` token, never PII, and do not regenerate on replay.
  if (!idempotentReplay && rawToken && rawToken.startsWith("frog_t_")) {
    qrDataUrl = await generateQr(rawToken);
  }

  return {
    ok: true,
    data: {
      reservationId: data.reservation_id,
      status: typeof data.status === "string" ? data.status : "confirmed",
      ticketCode:
        typeof data.ticket_code === "string" ? data.ticket_code : "",
      idempotentReplay,
      qrDataUrl,
    },
  };
}

/**
 * Cancels an existing confirmed reservation owned by the authenticated member.
 */
export async function cancelEventReservationForMember(
  input: CancelEventReservationInput,
  deps?: EventServerDeps,
): Promise<EventActionResult<CancelEventReservationResult>> {
  const parsed = cancelEventReservationInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid cancellation input",
      ),
    };
  }

  const getMember = deps?.requireMember ?? requireMember;
  const getClient = deps?.createClient ?? createClient;

  await getMember();

  const supabase = await getClient();
  const { data, error } = await supabase.rpc("cancel_event_reservation", {
    p_reservation_id: parsed.data.reservationId,
  });

  if (error) {
    return { ok: false, error: mapEventError(error) };
  }

  if (!isPlainRecord(data) || typeof data.reservation_id !== "number") {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Invalid reservation cancellation response from server.",
      },
    };
  }

  return {
    ok: true,
    data: {
      reservationId: data.reservation_id,
      status: typeof data.status === "string" ? data.status : "cancelled",
    },
  };
}

/**
 * Checks in a member event ticket (by opaque `frog_t_...` QR token or `FROG-EV-...` code)
 * for an authorized staff member assigned to the target store.
 */
export async function checkInEventTicketForStaff(
  input: CheckInEventTicketInput,
  deps?: EventServerDeps,
): Promise<EventActionResult<CheckInEventTicketResult>> {
  const parsed = checkInEventTicketInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: validationError(
        parsed.error.issues[0]?.message ?? "Invalid check-in input",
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
        "Staff role for the target store is required to check in tickets.",
      ),
    };
  }

  const supabase = await getClient();
  const { data, error } = await supabase.rpc("check_in_event_ticket", {
    p_token_or_code: parsed.data.tokenOrCode,
    p_store_id: parsed.data.storeId,
  });

  if (error) {
    return { ok: false, error: mapEventError(error) };
  }

  if (!isPlainRecord(data) || typeof data.ticket_id !== "number") {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Invalid ticket check-in response from server.",
      },
    };
  }

  return {
    ok: true,
    data: {
      ticketId: data.ticket_id,
      ticketCode:
        typeof data.ticket_code === "string" ? data.ticket_code : "",
      eventId: typeof data.event_id === "number" ? data.event_id : 0,
      checkedInAt:
        typeof data.checked_in_at === "string" ? data.checked_in_at : "",
    },
  };
}
