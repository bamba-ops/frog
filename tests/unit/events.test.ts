import { describe, expect, it, vi } from "vitest";
import type { MemberContext } from "@/lib/auth/session";
import { buildSimulatedBookingNotification } from "@/lib/events/notifications";
import {
  cancelEventReservationInputSchema,
  checkInEventTicketInputSchema,
  reserveEventSpotInputSchema,
} from "@/lib/events/schemas";
import {
  cancelEventReservationForMember,
  checkInEventTicketForStaff,
  filterPublishedEvents,
  getMemberBookingsSnapshot,
  getPublicEventBySlug,
  getPublicPublishedEvents,
  mapEventError,
  reserveEventSpotForMember,
  type EventPublicDbRow,
  type EventSupabaseClient,
} from "@/lib/events/server";
import type { Tables } from "@/lib/supabase/database.types";

function makeMemberContext(
  overrides: {
    userId?: string;
    membershipId?: number;
    membershipStatus?: string;
    staffRoles?: Tables<"staff_roles">[];
  } = {},
): MemberContext {
  const userId = overrides.userId ?? "00000000-0000-4000-8000-000000000101";
  const membershipId = overrides.membershipId ?? 42;
  const now = "2026-12-20T10:00:00.000Z";

  return {
    userId,
    email: "alex.morgan@demo.ma",
    profile: {
      id: userId,
      full_name: "Alex Morgan",
      phone: "+212600000001",
      preferred_locale: "fr",
      birthday_day: null,
      birthday_month: null,
      created_at: now,
      updated_at: now,
    },
    membership: {
      id: membershipId,
      user_id: userId,
      member_code: "FROG-0042",
      status: overrides.membershipStatus ?? "active",
      tier_label: "Pond Member",
      joined_at: now,
      updated_at: now,
    },
    loyaltyAccount: {
      id: 42,
      membership_id: membershipId,
      points_available: 60,
      points_held: 0,
      lifetime_points_earned: 120,
      spend_carry_centimes: 500,
      negative_debt_points: 0,
      updated_at: now,
    },
    staffRoles: overrides.staffRoles ?? [],
  };
}

function makeStaffRole(
  overrides: Partial<Tables<"staff_roles">> = {},
): Tables<"staff_roles"> {
  const now = "2026-12-20T10:00:00.000Z";
  return {
    id: overrides.id ?? 1,
    user_id: overrides.user_id ?? "00000000-0000-4000-8000-000000000201",
    role: overrides.role ?? "barista",
    store_id: overrides.store_id === undefined ? 1 : overrides.store_id,
    is_active: overrides.is_active ?? true,
    granted_by: null,
    created_at: now,
    updated_at: now,
  };
}

function makeEventRow(
  overrides: Partial<EventPublicDbRow> = {},
): EventPublicDbRow {
  return {
    id: overrides.id ?? 10,
    store_id: overrides.store_id ?? 1,
    slug: overrides.slug ?? "cupping-gauthier",
    title_fr: overrides.title_fr ?? "Cupping Origines Maroc",
    title_en: overrides.title_en ?? "Moroccan Origins Cupping",
    description_fr: overrides.description_fr ?? "Session dégustation filtre.",
    description_en: overrides.description_en ?? "Filter tasting session.",
    starts_at: overrides.starts_at ?? "2026-12-30T17:00:00.000Z",
    ends_at: overrides.ends_at ?? "2026-12-30T18:30:00.000Z",
    capacity: overrides.capacity ?? 12,
    confirmed_count: overrides.confirmed_count ?? 5,
    price_centimes: overrides.price_centimes ?? 15000,
    status: overrides.status ?? "published",
    image_path: overrides.image_path ?? null,
  };
}

describe("events — filterPublishedEvents", () => {
  it("strictly excludes draft ([DEMO]), cancelled, and completed events and computes seat counts", () => {
    const rows: EventPublicDbRow[] = [
      makeEventRow({
        id: 1,
        slug: "demo-draft-workshop",
        title_fr: "[DEMO] Latte Art Brouillon",
        status: "draft",
        capacity: 10,
        confirmed_count: 0,
      }),
      makeEventRow({
        id: 2,
        slug: "published-open",
        status: "published",
        capacity: 12,
        confirmed_count: 5,
      }),
      makeEventRow({
        id: 3,
        slug: "published-full",
        status: "published",
        capacity: 8,
        confirmed_count: 8,
      }),
      makeEventRow({
        id: 4,
        slug: "cancelled-event",
        status: "cancelled",
        capacity: 10,
        confirmed_count: 2,
      }),
      makeEventRow({
        id: 5,
        slug: "completed-event",
        status: "completed",
        capacity: 10,
        confirmed_count: 10,
      }),
      makeEventRow({
        id: 6,
        slug: "published-overbooked-guard",
        status: "published",
        capacity: 4,
        confirmed_count: 5,
      }),
    ];

    const result = filterPublishedEvents(rows);

    expect(result.map((e) => e.slug)).toEqual([
      "published-open",
      "published-full",
      "published-overbooked-guard",
    ]);

    expect(result[0]).toMatchObject({
      id: 2,
      capacity: 12,
      confirmedCount: 5,
      remainingSeats: 7,
      isFull: false,
      status: "published",
    });

    expect(result[1]).toMatchObject({
      id: 3,
      capacity: 8,
      confirmedCount: 8,
      remainingSeats: 0,
      isFull: true,
    });

    expect(result[2]).toMatchObject({
      id: 6,
      remainingSeats: 0,
      isFull: true,
    });
  });
});

describe("events — Zod input schemas", () => {
  it("rejects invalid reserveEventSpotInputSchema payloads", () => {
    expect(
      reserveEventSpotInputSchema.safeParse({
        eventId: 0,
        idempotencyKey: "valid-key-001",
      }).success,
    ).toBe(false);

    expect(
      reserveEventSpotInputSchema.safeParse({
        eventId: 1.5,
        idempotencyKey: "valid-key-001",
      }).success,
    ).toBe(false);

    expect(
      reserveEventSpotInputSchema.safeParse({
        eventId: 10,
        idempotencyKey: "   abc   ",
      }).success,
    ).toBe(false);

    expect(
      reserveEventSpotInputSchema.safeParse({
        eventId: 10,
        idempotencyKey: "k".repeat(121),
      }).success,
    ).toBe(false);

    expect(
      reserveEventSpotInputSchema.safeParse({
        eventId: 10,
        idempotencyKey: "  idem-event-10-member-42  ",
      }).success,
    ).toBe(true);
  });

  it("rejects invalid cancelEventReservationInputSchema payloads", () => {
    expect(
      cancelEventReservationInputSchema.safeParse({ reservationId: -3 }).success,
    ).toBe(false);
    expect(
      cancelEventReservationInputSchema.safeParse({ reservationId: 0 }).success,
    ).toBe(false);
    expect(
      cancelEventReservationInputSchema.safeParse({ reservationId: 2.2 }).success,
    ).toBe(false);
    expect(
      cancelEventReservationInputSchema.safeParse({ reservationId: 99 }).success,
    ).toBe(true);
  });

  it("rejects invalid checkInEventTicketInputSchema payloads", () => {
    expect(
      checkInEventTicketInputSchema.safeParse({
        tokenOrCode: "  abc ",
        storeId: 1,
      }).success,
    ).toBe(false);

    expect(
      checkInEventTicketInputSchema.safeParse({
        tokenOrCode: "t".repeat(121),
        storeId: 1,
      }).success,
    ).toBe(false);

    expect(
      checkInEventTicketInputSchema.safeParse({
        tokenOrCode: "FROG-EV-ABC123",
        storeId: 0,
      }).success,
    ).toBe(false);

    expect(
      checkInEventTicketInputSchema.safeParse({
        tokenOrCode: "frog_t_0123456789abcdef0123456789abcdef",
        storeId: 1,
      }).success,
    ).toBe(true);
  });
});

describe("events — reservation concurrency, zero-PII QR & idempotent replay", () => {
  it("allows only 1 winner on last-seat concurrency, emits zero-PII frog_t_ QR, and skips QR regen on replay", async () => {
    let confirmedCount = 9;
    const capacity = 10;
    const reservationsByKey = new Map<
      string,
      {
        reservationId: number;
        membershipId: number;
        eventId: number;
        ticketCode: string;
      }
    >();
    let nextReservationId = 500;

    const qrPayloads: string[] = [];
    const generateQrDataUrl = vi.fn(async (token: string) => {
      qrPayloads.push(token);
      return `data:image/png;base64,QR(${token})`;
    });

    const createMockClientForMember = (membershipId: number) => async () =>
      ({
        rpc: vi.fn(
          async (
            fn: string,
            args: { p_event_id: number; p_idempotency_key: string },
          ) => {
            expect(fn).toBe("reserve_event_spot");

            const existing = reservationsByKey.get(args.p_idempotency_key);
            if (existing) {
              if (
                existing.membershipId !== membershipId ||
                existing.eventId !== args.p_event_id
              ) {
                return {
                  data: null,
                  error: { code: "23505", message: "Idempotency key conflict" },
                };
              }
              return {
                data: {
                  reservation_id: existing.reservationId,
                  status: "confirmed",
                  ticket_code: existing.ticketCode,
                  idempotent_replay: true,
                },
                error: null,
              };
            }

            if (confirmedCount >= capacity) {
              return {
                data: null,
                error: {
                  code: "P0001",
                  message: "Event is at full capacity (10/10 seats)",
                },
              };
            }

            confirmedCount += 1;
            const reservationId = nextReservationId++;
            const ticketCode = `FROG-EV-A${reservationId}`;
            const rawToken = `frog_t_${"ab".repeat(24)}`;
            reservationsByKey.set(args.p_idempotency_key, {
              reservationId,
              membershipId,
              eventId: args.p_event_id,
              ticketCode,
            });

            return {
              data: {
                reservation_id: reservationId,
                status: "confirmed",
                ticket_code: ticketCode,
                ticket_token: rawToken,
                idempotent_replay: false,
              },
              error: null,
            };
          },
        ),
      }) as unknown as EventSupabaseClient;

    const memberA = makeMemberContext({ membershipId: 42 });
    const memberB = makeMemberContext({
      userId: "00000000-0000-4000-8000-000000000102",
      membershipId: 43,
    });

    const [resA, resB] = await Promise.all([
      reserveEventSpotForMember(
        { eventId: 10, idempotencyKey: "idem-seat-member-42" },
        {
          requireMember: async () => memberA,
          createClient: createMockClientForMember(42),
          generateQrDataUrl,
        },
      ),
      reserveEventSpotForMember(
        { eventId: 10, idempotencyKey: "idem-seat-member-43" },
        {
          requireMember: async () => memberB,
          createClient: createMockClientForMember(43),
          generateQrDataUrl,
        },
      ),
    ]);

    const successes = [resA, resB].filter((r) => r.ok);
    const failures = [resA, resB].filter((r) => !r.ok);

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);

    const winner = successes[0];
    if (!winner.ok) {
      throw new Error("Expected a winning reservation");
    }
    expect(winner.data.idempotentReplay).toBe(false);
    expect(winner.data.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(generateQrDataUrl).toHaveBeenCalledTimes(1);

    // Zero PII in QR payload: strictly opaque `frog_t_...` token
    expect(qrPayloads).toHaveLength(1);
    expect(qrPayloads[0]).toMatch(/^frog_t_[a-f0-9]+$/);
    expect(qrPayloads[0]).not.toContain("@");
    expect(qrPayloads[0]).not.toContain("Alex");
    expect(qrPayloads[0]).not.toContain("212");

    const loser = failures[0];
    if (loser.ok) {
      throw new Error("Expected capacity failure");
    }
    expect(loser.error.code).toBe("business_rule");
    expect(loser.error.sqlstate).toBe("P0001");

    // Idempotent replay for member A returns metadata with qrDataUrl = null and no extra QR call
    const replay = await reserveEventSpotForMember(
      { eventId: 10, idempotencyKey: "idem-seat-member-42" },
      {
        requireMember: async () => memberA,
        createClient: createMockClientForMember(42),
        generateQrDataUrl,
      },
    );
    expect(replay.ok).toBe(true);
    if (replay.ok) {
      expect(replay.data.idempotentReplay).toBe(true);
      expect(replay.data.qrDataUrl).toBeNull();
      expect(replay.data.reservationId).toBe(winner.data.reservationId);
    }
    expect(generateQrDataUrl).toHaveBeenCalledTimes(1);

    // Reusing the same idempotencyKey for a different eventId triggers 23505 conflict
    const crossEventReplay = await reserveEventSpotForMember(
      { eventId: 99, idempotencyKey: "idem-seat-member-42" },
      {
        requireMember: async () => memberA,
        createClient: createMockClientForMember(42),
        generateQrDataUrl,
      },
    );
    expect(crossEventReplay.ok).toBe(false);
    if (!crossEventReplay.ok) {
      expect(crossEventReplay.error.code).toBe("conflict");
      expect(crossEventReplay.error.sqlstate).toBe("23505");
    }
  });

  it("blocks suspended members before calling RPC", async () => {
    const rpcSpy = vi.fn();
    const result = await reserveEventSpotForMember(
      { eventId: 10, idempotencyKey: "idem-suspended-member" },
      {
        requireMember: async () =>
          makeMemberContext({ membershipStatus: "suspended" }),
        createClient: async () =>
          ({ rpc: rpcSpy }) as unknown as EventSupabaseClient,
      },
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("unauthorized");
      expect(result.error.sqlstate).toBe("42501");
    }
    expect(rpcSpy).not.toHaveBeenCalled();
  });
});

describe("events — check-in RBAC, double scan rejection & cancellation", () => {
  it("allows single check-in for authorized store barista and rejects double check-in with P0001", async () => {
    let checkedIn = false;
    const rpc = vi.fn(async () => {
      if (checkedIn) {
        return {
          data: null,
          error: {
            code: "P0001",
            message: "Ticket FROG-EV-XYZ999 already checked in",
          },
        };
      }
      checkedIn = true;
      return {
        data: {
          ticket_id: 77,
          ticket_code: "FROG-EV-XYZ999",
          event_id: 10,
          checked_in_at: "2026-12-30T16:55:00.000Z",
        },
        error: null,
      };
    });

    const baristaCtx = makeMemberContext({
      staffRoles: [makeStaffRole({ role: "barista", store_id: 1 })],
    });

    const firstScan = await checkInEventTicketForStaff(
      { tokenOrCode: "frog_t_abcdef0123456789", storeId: 1 },
      {
        requireStaffRole: async () => baristaCtx,
        createClient: async () => ({ rpc }) as unknown as EventSupabaseClient,
      },
    );

    expect(firstScan.ok).toBe(true);
    if (firstScan.ok) {
      expect(firstScan.data).toEqual({
        ticketId: 77,
        ticketCode: "FROG-EV-XYZ999",
        eventId: 10,
        checkedInAt: "2026-12-30T16:55:00.000Z",
      });
    }

    const secondScan = await checkInEventTicketForStaff(
      { tokenOrCode: "frog_t_abcdef0123456789", storeId: 1 },
      {
        requireStaffRole: async () => baristaCtx,
        createClient: async () => ({ rpc }) as unknown as EventSupabaseClient,
      },
    );

    expect(secondScan.ok).toBe(false);
    if (!secondScan.ok) {
      expect(secondScan.error.code).toBe("business_rule");
      expect(secondScan.error.sqlstate).toBe("P0001");
    }
  });

  it("blocks non-staff members and baristas from another store with 42501 before calling RPC", async () => {
    const rpcSpy = vi.fn();

    const nonStaffResult = await checkInEventTicketForStaff(
      { tokenOrCode: "FROG-EV-XYZ999", storeId: 1 },
      {
        requireStaffRole: async () => makeMemberContext({ staffRoles: [] }),
        createClient: async () =>
          ({ rpc: rpcSpy }) as unknown as EventSupabaseClient,
      },
    );
    expect(nonStaffResult.ok).toBe(false);
    if (!nonStaffResult.ok) {
      expect(nonStaffResult.error.code).toBe("unauthorized");
      expect(nonStaffResult.error.sqlstate).toBe("42501");
    }

    const otherStoreBaristaResult = await checkInEventTicketForStaff(
      { tokenOrCode: "FROG-EV-XYZ999", storeId: 1 },
      {
        requireStaffRole: async () =>
          makeMemberContext({
            staffRoles: [makeStaffRole({ role: "barista", store_id: 2 })],
          }),
        createClient: async () =>
          ({ rpc: rpcSpy }) as unknown as EventSupabaseClient,
      },
    );
    expect(otherStoreBaristaResult.ok).toBe(false);
    if (!otherStoreBaristaResult.ok) {
      expect(otherStoreBaristaResult.error.code).toBe("unauthorized");
      expect(otherStoreBaristaResult.error.sqlstate).toBe("42501");
    }

    expect(rpcSpy).not.toHaveBeenCalled();
  });

  it("cancels a member reservation via RPC and maps unauthorized cancellation", async () => {
    const okResult = await cancelEventReservationForMember(
      { reservationId: 500 },
      {
        requireMember: async () => makeMemberContext(),
        createClient: async () =>
          ({
            rpc: vi.fn(async () => ({
              data: { reservation_id: 500, status: "cancelled" },
              error: null,
            })),
          }) as unknown as EventSupabaseClient,
      },
    );
    expect(okResult).toEqual({
      ok: true,
      data: { reservationId: 500, status: "cancelled" },
    });

    const forbiddenResult = await cancelEventReservationForMember(
      { reservationId: 999 },
      {
        requireMember: async () => makeMemberContext(),
        createClient: async () =>
          ({
            rpc: vi.fn(async () => ({
              data: null,
              error: {
                code: "42501",
                message: "Not authorized to cancel this reservation",
              },
            })),
          }) as unknown as EventSupabaseClient,
      },
    );
    expect(forbiddenResult.ok).toBe(false);
    if (!forbiddenResult.ok) {
      expect(forbiddenResult.error.code).toBe("unauthorized");
      expect(forbiddenResult.error.sqlstate).toBe("42501");
    }
  });
});

describe("events — public queries & member bookings snapshot", () => {
  it("queries only published events and filters non-published rows defensively", async () => {
    const eqSpy = vi.fn();
    const orderSpy = vi.fn();

    const queryBuilder = {
      select: vi.fn(() => queryBuilder),
      eq: vi.fn((col: string, val: unknown) => {
        eqSpy(col, val);
        return queryBuilder;
      }),
      order: vi.fn((col: string, opts: unknown) => {
        orderSpy(col, opts);
        return queryBuilder;
      }),
      maybeSingle: vi.fn(async () => ({
        data: makeEventRow({ slug: "cupping-gauthier", status: "published" }),
        error: null,
      })),
      then: (resolve: (val: unknown) => void) =>
        resolve({
          data: [
            makeEventRow({ id: 1, slug: "published-1", status: "published" }),
            makeEventRow({ id: 2, slug: "draft-leaked", status: "draft" }),
          ],
          error: null,
        }),
    };

    const mockClient = {
      from: vi.fn(() => queryBuilder),
    } as unknown as EventSupabaseClient;

    const list = await getPublicPublishedEvents({
      createClient: async () => mockClient,
    });
    expect(eqSpy).toHaveBeenCalledWith("status", "published");
    expect(orderSpy).toHaveBeenCalledWith("starts_at", { ascending: true });
    expect(list).toHaveLength(1);
    expect(list[0]?.slug).toBe("published-1");

    const single = await getPublicEventBySlug("cupping-gauthier", {
      createClient: async () => mockClient,
    });
    expect(single?.slug).toBe("cupping-gauthier");
  });

  it("loads member bookings without selecting or exposing token_hash", async () => {
    let capturedSelect = "";
    const queryBuilder = {
      select: vi.fn((cols: string) => {
        capturedSelect = cols;
        return queryBuilder;
      }),
      eq: vi.fn(() => queryBuilder),
      order: vi.fn(() => queryBuilder),
      then: (resolve: (val: unknown) => void) =>
        resolve({
          data: [
            {
              id: 500,
              event_id: 10,
              seats: 1,
              status: "confirmed",
              payment_status: "pay_at_counter",
              cancelled_at: null,
              created_at: "2026-12-28T12:00:00.000Z",
              events: {
                id: 10,
                store_id: 1,
                slug: "cupping-gauthier",
                title_fr: "Cupping Origines Maroc",
                title_en: "Moroccan Origins Cupping",
                starts_at: "2026-12-30T17:00:00.000Z",
                ends_at: "2026-12-30T18:30:00.000Z",
                price_centimes: 15000,
                status: "published",
              },
              event_tickets: {
                id: 77,
                ticket_code: "FROG-EV-XYZ999",
                checked_in_at: null,
                created_at: "2026-12-28T12:00:00.000Z",
              },
            },
          ],
          error: null,
        }),
    };

    const bookings = await getMemberBookingsSnapshot({
      requireMember: async () => makeMemberContext(),
      createClient: async () =>
        ({
          from: vi.fn(() => queryBuilder),
        }) as unknown as EventSupabaseClient,
    });

    expect(capturedSelect).not.toContain("token_hash");
    expect(bookings).toHaveLength(1);
    expect(bookings[0]?.ticket?.ticketCode).toBe("FROG-EV-XYZ999");
    expect("token_hash" in (bookings[0]?.ticket ?? {})).toBe(false);
  });
});

describe("events — simulated notifications (FR/EN, Casablanca, MAD, zero PII)", () => {
  it("builds FR confirmation for a paid workshop in MAD with Africa/Casablanca time and zero PII", () => {
    const notif = buildSimulatedBookingNotification({
      kind: "confirmation",
      locale: "fr",
      eventTitle: "Atelier V60 Gauthier",
      startsAt: "2026-12-30T17:00:00.000Z",
      endsAt: "2026-12-30T18:30:00.000Z",
      priceCentimes: 15000,
      ticketCode: "FROG-EV-AB12CD",
      memberCode: "FROG-0042",
    });

    expect(notif.mode).toBe("simulated");
    expect(notif.kind).toBe("confirmation");
    expect(notif.locale).toBe("fr");
    expect(notif.formattedTimeRange).toBe("18:00 – 19:30");
    expect(notif.formattedPrice).toBe("150 DH");
    expect(notif.subject).toContain("Confirmation");
    expect(notif.subject).toContain("Atelier V60 Gauthier");

    const joinedBody = notif.bodyLines.join(" ");
    expect(joinedBody).toContain("Africa/Casablanca");
    expect(joinedBody).toContain("150 DH");
    expect(joinedBody).toContain("comptoir");
    expect(joinedBody).toContain("FROG-EV-AB12CD");
    expect(joinedBody).toContain("FROG-0042");
    expect(joinedBody).not.toContain("@");
  });

  it("builds EN reminder for a free workshop with Africa/Casablanca time and zero PII", () => {
    const notif = buildSimulatedBookingNotification({
      kind: "reminder",
      locale: "en",
      eventTitle: "Sunday Coffee Club Meetup",
      startsAt: "2026-12-30T09:00:00.000Z",
      endsAt: "2026-12-30T10:30:00.000Z",
      priceCentimes: 0,
      ticketCode: "FROG-EV-FREE01",
      memberCode: "FROG-0042",
    });

    expect(notif.mode).toBe("simulated");
    expect(notif.kind).toBe("reminder");
    expect(notif.locale).toBe("en");
    expect(notif.formattedTimeRange).toBe("10:00 – 11:30");
    expect(notif.formattedPrice).toBe("Free");
    expect(notif.subject).toContain("reminder");

    const joinedBody = notif.bodyLines.join(" ");
    expect(joinedBody).toContain("Africa/Casablanca");
    expect(joinedBody).toContain("Free");
    expect(joinedBody).not.toContain("pay at counter");
    expect(joinedBody).not.toContain("@");
  });
});

describe("events — mapEventError", () => {
  it("maps PostgreSQL SQLSTATE codes cleanly without leaking raw SQL messages", () => {
    expect(
      mapEventError({ code: "42501", message: "raw pg secret detail" }),
    ).toMatchObject({ code: "unauthorized", sqlstate: "42501" });
    expect(
      mapEventError({ code: "23505", message: "unique_violation raw" }),
    ).toMatchObject({ code: "conflict", sqlstate: "23505" });
    expect(
      mapEventError({ code: "P0001", message: "capacity full raw" }),
    ).toMatchObject({ code: "business_rule", sqlstate: "P0001" });
    expect(
      mapEventError({ code: "P0002", message: "not found raw" }),
    ).toMatchObject({ code: "not_found", sqlstate: "P0002" });
    expect(
      mapEventError({ code: "22023", message: "invalid parameter raw" }),
    ).toMatchObject({ code: "validation", sqlstate: "22023" });

    const mapped = mapEventError({
      code: "42501",
      message: "table public.event_tickets detail",
    });
    expect(mapped.message).not.toContain("event_tickets");
    expect(mapEventError(new Error("boom")).code).toBe("unknown");
  });
});
