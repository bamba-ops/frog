import { beforeEach, describe, expect, it, vi } from "vitest";

const { getUserMock, fromMock, createClientMock, redirectMock } = vi.hoisted(
  () => {
    const getUser = vi.fn();
    const from = vi.fn();
    const createClient = vi.fn(async () => ({
      auth: {
        getUser,
      },
      from,
    }));

    return {
      getUserMock: getUser,
      fromMock: from,
      createClientMock: createClient,
      redirectMock: vi.fn(),
    };
  },
);

vi.mock("react", () => ({
  cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: createClientMock,
}));

import { getOptionalMemberSummary } from "@/lib/auth/session";

type QueryResult = { data: unknown; error: { message: string } | null };

function createQueryBuilder(result: QueryResult) {
  const resolveResult = () => Promise.resolve(result);
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    maybeSingle: vi.fn(() => resolveResult()),
    then: (
      onFulfilled?: (value: QueryResult) => unknown,
      onRejected?: (reason: unknown) => unknown,
    ) => resolveResult().then(onFulfilled, onRejected),
  };

  return builder;
}

describe("getOptionalMemberSummary", () => {
  const userId = "11111111-1111-4111-8111-111111111111";

  beforeEach(() => {
    vi.clearAllMocks();
    createClientMock.mockImplementation(async () => ({
      auth: {
        getUser: getUserMock,
      },
      from: fromMock,
    }));
  });

  it("returns null with zero DB queries for an anonymous visitor", async () => {
    getUserMock.mockResolvedValueOnce({
      data: { user: null },
    });

    const summary = await getOptionalMemberSummary();

    expect(summary).toBeNull();
    expect(fromMock).not.toHaveBeenCalled();
  });

  it("returns standard member summary with isStaff=false and isAdminOrManager=false even if user_metadata claims admin", async () => {
    getUserMock.mockResolvedValueOnce({
      data: {
        user: {
          id: userId,
          email: "member@demo.ma",
          user_metadata: {
            full_name: "Demo Member",
            role: "admin",
            is_staff: true,
          },
        },
      },
    });

    const profileBuilder = createQueryBuilder({
      data: { full_name: "Nadia Benali" },
      error: null,
    });
    const membershipBuilder = createQueryBuilder({
      data: {
        member_code: "FROG-042819",
        loyalty_accounts: { points_available: 125 },
      },
      error: null,
    });
    const staffRolesBuilder = createQueryBuilder({
      data: [],
      error: null,
    });

    fromMock.mockImplementation((table: string) => {
      if (table === "profiles") return profileBuilder;
      if (table === "memberships") return membershipBuilder;
      if (table === "staff_roles") return staffRolesBuilder;
      throw new Error(`Unexpected table: ${table}`);
    });

    const summary = await getOptionalMemberSummary();

    expect(summary).toEqual({
      firstName: "Nadia",
      fullName: "Nadia Benali",
      memberCode: "FROG-042819",
      pointsAvailable: 125,
      isStaff: false,
      isAdminOrManager: false,
    });
    expect(fromMock).toHaveBeenCalledWith("staff_roles");
    expect(staffRolesBuilder.select).toHaveBeenCalledWith("role");
    expect(staffRolesBuilder.eq).toHaveBeenCalledWith("user_id", userId);
    expect(staffRolesBuilder.eq).toHaveBeenCalledWith("is_active", true);
  });

  it("returns isStaff=true and isAdminOrManager=false for an active barista", async () => {
    getUserMock.mockResolvedValueOnce({
      data: {
        user: {
          id: userId,
          email: "barista@demo.ma",
          user_metadata: {},
        },
      },
    });

    const profileBuilder = createQueryBuilder({
      data: { full_name: "Karim Barista" },
      error: null,
    });
    const membershipBuilder = createQueryBuilder({
      data: {
        member_code: "FROG-100200",
        loyalty_accounts: [{ points_available: 40 }],
      },
      error: null,
    });
    const staffRolesBuilder = createQueryBuilder({
      data: [{ role: "barista" }],
      error: null,
    });

    fromMock.mockImplementation((table: string) => {
      if (table === "profiles") return profileBuilder;
      if (table === "memberships") return membershipBuilder;
      if (table === "staff_roles") return staffRolesBuilder;
      throw new Error(`Unexpected table: ${table}`);
    });

    const summary = await getOptionalMemberSummary();

    expect(summary).toEqual({
      firstName: "Karim",
      fullName: "Karim Barista",
      memberCode: "FROG-100200",
      pointsAvailable: 40,
      isStaff: true,
      isAdminOrManager: false,
    });
  });

  it.each(["admin", "manager"] as const)(
    "returns isStaff=true and isAdminOrManager=true for an active %s",
    async (role) => {
      getUserMock.mockResolvedValueOnce({
        data: {
          user: {
            id: userId,
            email: `${role}@demo.ma`,
            user_metadata: {},
          },
        },
      });

      const profileBuilder = createQueryBuilder({
        data: { full_name: "Salma Ops" },
        error: null,
      });
      const membershipBuilder = createQueryBuilder({
        data: {
          member_code: "FROG-900100",
          loyalty_accounts: { points_available: 210 },
        },
        error: null,
      });
      const staffRolesBuilder = createQueryBuilder({
        data: [{ role }],
        error: null,
      });

      fromMock.mockImplementation((table: string) => {
        if (table === "profiles") return profileBuilder;
        if (table === "memberships") return membershipBuilder;
        if (table === "staff_roles") return staffRolesBuilder;
        throw new Error(`Unexpected table: ${table}`);
      });

      const summary = await getOptionalMemberSummary();

      expect(summary).toEqual({
        firstName: "Salma",
        fullName: "Salma Ops",
        memberCode: "FROG-900100",
        pointsAvailable: 210,
        isStaff: true,
        isAdminOrManager: true,
      });
    },
  );

  it("returns null cleanly without throwing when createClient or getUser rejects (offline/network error)", async () => {
    createClientMock.mockRejectedValueOnce(new Error("fetch failed"));
    await expect(getOptionalMemberSummary()).resolves.toBeNull();

    getUserMock.mockRejectedValueOnce(new Error("network timeout"));
    await expect(getOptionalMemberSummary()).resolves.toBeNull();
  });
});
