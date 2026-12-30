import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const {
  mockGetClaims,
  mockGetUser,
  mockFrom,
  mockRedirect,
} = vi.hoisted(() => ({
  mockGetClaims: vi.fn(),
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
  mockRedirect: vi.fn((url: string): never => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    cache: <T extends (...args: never[]) => unknown>(fn: T): T => fn,
  };
});

vi.mock("next/navigation", () => ({
  redirect: mockRedirect,
}));

vi.mock("@/lib/utils", () => ({
  hasEnvVars: true,
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getClaims: mockGetClaims,
    },
  })),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
    from: mockFrom,
  })),
}));

import {
  AuthNetworkUnavailableError,
  NETWORK_UNAVAILABLE_ERROR_CODE,
  hasSupabaseAuthCookie,
  isAuthNetworkError,
} from "@/lib/auth/network-error";
import { updateSession } from "@/lib/supabase/proxy";
import { requireMember } from "@/lib/auth/session";
import { GET as getSessionStatus } from "@/app/api/auth/session-status/route";

describe("lib/auth/network-error", () => {
  describe("isAuthNetworkError", () => {
    it("returns true for real network and connectivity errors", () => {
      expect(isAuthNetworkError(new AuthNetworkUnavailableError())).toBe(true);
      expect(
        isAuthNetworkError({
          name: "AuthRetryableFetchError",
          status: 0,
          message: "fetch failed",
        }),
      ).toBe(true);
      expect(
        isAuthNetworkError({
          __isAuthError: true,
          status: 0,
          message: "Unknown network failure",
        }),
      ).toBe(true);
      expect(isAuthNetworkError(new TypeError("fetch failed"))).toBe(true);
      expect(
        isAuthNetworkError(
          Object.assign(new Error("connect failed"), {
            cause: { code: "ENOTFOUND" },
          }),
        ),
      ).toBe(true);
      expect(
        isAuthNetworkError(
          Object.assign(new Error("request timeout"), { code: "ETIMEDOUT" }),
        ),
      ).toBe(true);
      expect(
        isAuthNetworkError({
          message: "TypeError: Failed to fetch",
        }),
      ).toBe(true);
      expect(
        isAuthNetworkError({
          code: "ECONNREFUSED",
          message: "Connection refused",
        }),
      ).toBe(true);
    });

    it("returns false for 4xx auth errors, expired/invalid JWTs, and nullish inputs", () => {
      expect(
        isAuthNetworkError({
          name: "AuthApiError",
          status: 401,
          message: "Invalid JWT",
        }),
      ).toBe(false);
      expect(
        isAuthNetworkError({
          name: "AuthApiError",
          status: 403,
          message: "Forbidden",
        }),
      ).toBe(false);
      expect(
        isAuthNetworkError({
          name: "AuthApiError",
          status: 400,
          code: "session_not_found",
          message: "Session from session_id claim in JWT does not exist",
        }),
      ).toBe(false);
      expect(
        isAuthNetworkError({
          status: 401,
          message: "fetch failed",
        }),
      ).toBe(false);
      expect(isAuthNetworkError(null)).toBe(false);
      expect(isAuthNetworkError(undefined)).toBe(false);
      expect(isAuthNetworkError({})).toBe(false);
    });

    it("exposes a safe error code without PII on AuthNetworkUnavailableError", () => {
      const err = new AuthNetworkUnavailableError();
      expect(err.name).toBe("AuthNetworkUnavailableError");
      expect(err.message).toBe(NETWORK_UNAVAILABLE_ERROR_CODE);
      expect(err.message).toBe("FROG_NETWORK_UNAVAILABLE");
    });
  });

  describe("hasSupabaseAuthCookie", () => {
    it("detects standard and chunked Supabase auth cookies", () => {
      expect(
        hasSupabaseAuthCookie([
          { name: "sb-fdrcwmnfyzbiygkceigf-auth-token", value: "token-value" },
        ]),
      ).toBe(true);
      expect(
        hasSupabaseAuthCookie([
          { name: "sb-fdrcwmnfyzbiygkceigf-auth-token.0", value: "chunk-0" },
        ]),
      ).toBe(true);
      expect(
        hasSupabaseAuthCookie([
          { name: "next-locale", value: "fr" },
          { name: "sb-frog_dev-auth-token.1", value: "chunk-1" },
        ]),
      ).toBe(true);
    });

    it("returns false for empty values or non-auth cookies", () => {
      expect(hasSupabaseAuthCookie([])).toBe(false);
      expect(
        hasSupabaseAuthCookie([
          { name: "sb-fdrcwmnfyzbiygkceigf-auth-token", value: "" },
          { name: "sb-fdrcwmnfyzbiygkceigf-auth-token.0", value: "   " },
        ]),
      ).toBe(false);
      expect(
        hasSupabaseAuthCookie([
          { name: "next-locale", value: "fr" },
          {
            name: "sb-fdrcwmnfyzbiygkceigf-auth-token-code-verifier",
            value: "abc",
          },
        ]),
      ).toBe(false);
    });
  });
});

describe("updateSession (lib/supabase/proxy.ts)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("preserves session and sets x-frog-network-degraded header when authenticated member hits a network error on /club", async () => {
    mockGetClaims.mockResolvedValue({
      data: null,
      error: {
        name: "AuthRetryableFetchError",
        status: 0,
        message: "fetch failed",
      },
    });

    const request = new NextRequest("http://localhost:3000/club", {
      headers: {
        cookie: "sb-fdrcwmnfyzbiygkceigf-auth-token=opaque-session-token",
      },
    });

    const response = await updateSession(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-frog-network-degraded")).toBe("1");
  });

  it("preserves session when getClaims throws a network exception for a member with auth cookie", async () => {
    mockGetClaims.mockRejectedValue(
      Object.assign(new TypeError("fetch failed"), {
        cause: { code: "ENOTFOUND" },
      }),
    );

    const request = new NextRequest("http://localhost:3000/club/card", {
      headers: {
        cookie: "sb-fdrcwmnfyzbiygkceigf-auth-token.0=chunked-session-token",
      },
    });

    const response = await updateSession(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-frog-network-degraded")).toBe("1");
  });

  it("redirects anonymous visitor without auth cookie to /login even on network error", async () => {
    mockGetClaims.mockResolvedValue({
      data: null,
      error: {
        name: "AuthRetryableFetchError",
        status: 0,
        message: "fetch failed",
      },
    });

    const request = new NextRequest("http://localhost:3000/club");
    const response = await updateSession(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/login");
    expect(response.headers.get("x-frog-network-degraded")).toBeNull();
  });

  it("redirects member with genuinely expired session (non-network error) to /login", async () => {
    mockGetClaims.mockResolvedValue({
      data: null,
      error: {
        name: "AuthApiError",
        status: 401,
        message: "Invalid JWT",
      },
    });

    const request = new NextRequest("http://localhost:3000/club", {
      headers: {
        cookie: "sb-fdrcwmnfyzbiygkceigf-auth-token=expired-token",
      },
    });

    const response = await updateSession(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/login");
    expect(response.headers.get("x-frog-network-degraded")).toBeNull();
  });
});

describe("requireMember (lib/auth/session.ts)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("throws AuthNetworkUnavailableError and does not redirect on getUser network error", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: {
        name: "AuthRetryableFetchError",
        status: 0,
        message: "fetch failed",
      },
    });

    await expect(requireMember()).rejects.toBeInstanceOf(
      AuthNetworkUnavailableError,
    );
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("throws AuthNetworkUnavailableError when getUser throws a connectivity exception", async () => {
    mockGetUser.mockRejectedValue(
      Object.assign(new Error("connect ETIMEDOUT"), { code: "ETIMEDOUT" }),
    );

    await expect(requireMember()).rejects.toBeInstanceOf(
      AuthNetworkUnavailableError,
    );
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("throws AuthNetworkUnavailableError when member DB queries fail with a network error", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-1", email: "member@example.test" } },
      error: null,
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "staff_roles") {
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({
                data: null,
                error: { message: "TypeError: fetch failed" },
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            single: async () => ({
              data: null,
              error: { message: "TypeError: fetch failed" },
            }),
          }),
        }),
      };
    });

    await expect(requireMember()).rejects.toBeInstanceOf(
      AuthNetworkUnavailableError,
    );
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("redirects to /login when session is genuinely absent", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: null,
    });

    await expect(requireMember()).rejects.toThrow("NEXT_REDIRECT:/login");
    expect(mockRedirect).toHaveBeenCalledWith("/login");
  });
});

describe("GET /api/auth/session-status", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 authenticated with no-store and zero PII for a valid session", async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: "00000000-0000-0000-0000-000000000001",
          email: "synthetic-member@example.test",
        },
      },
      error: null,
    });

    const response = await getSessionStatus();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(body).toEqual({ status: "authenticated" });
    expect(JSON.stringify(body)).not.toContain("synthetic-member");
  });

  it("returns 200 unauthenticated with no-store for an expired or missing session", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: {
        name: "AuthApiError",
        status: 401,
        message: "Invalid JWT",
      },
    });

    const response = await getSessionStatus();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(body).toEqual({ status: "unauthenticated" });
  });

  it("returns 503 network_error with no-store when Supabase is unreachable", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: {
        name: "AuthRetryableFetchError",
        status: 0,
        message: "fetch failed",
      },
    });

    const response = await getSessionStatus();
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(body).toEqual({ status: "network_error" });
  });

  it("returns 503 network_error with no-store when getUser throws a network exception", async () => {
    mockGetUser.mockRejectedValue(
      Object.assign(new TypeError("fetch failed"), {
        cause: { code: "ENOTFOUND" },
      }),
    );

    const response = await getSessionStatus();
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(body).toEqual({ status: "network_error" });
  });
});
