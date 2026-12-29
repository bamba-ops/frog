import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sanitizeRedirectPath } from "@/lib/auth/schemas";
import { scrubSensitiveData, scrubSensitiveText } from "@/lib/security/pii-scrub";

const {
  revalidatePathMock,
  cookieSetMock,
  cookiesMock,
  redirectMock,
  toDataURLMock,
  getUserMock,
  fromMock,
  rpcMock,
  createClientMock,
} = vi.hoisted(() => {
  const cookieSet = vi.fn();
  const getUser = vi.fn();
  const from = vi.fn();
  const rpc = vi.fn();

  return {
    revalidatePathMock: vi.fn(),
    cookieSetMock: cookieSet,
    cookiesMock: vi.fn(async () => ({
      set: cookieSet,
    })),
    redirectMock: vi.fn(),
    toDataURLMock: vi.fn(async () => "data:image/png;base64,MOCK_QR"),
    getUserMock: getUser,
    fromMock: from,
    rpcMock: rpc,
    createClientMock: vi.fn(async () => ({
      auth: {
        getUser,
        signOut: vi.fn(),
      },
      from,
      rpc,
    })),
  };
});

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("next/headers", () => ({
  cookies: cookiesMock,
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

vi.mock("qrcode", () => ({
  default: {
    toDataURL: toDataURLMock,
  },
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: createClientMock,
}));

import {
  issueMemberQrAction,
  recordRegistrationConsentsAction,
  updateProfileAction,
} from "@/app/actions/auth";

const ROOT_DIR = process.cwd();
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs"]);

function collectSourceFiles(relDir: string): string[] {
  const absDir = path.join(ROOT_DIR, relDir);
  if (!fs.existsSync(absDir)) {
    return [];
  }

  const files: string[] = [];
  const stack = [absDir];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;

    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === ".next") {
        continue;
      }
      const entryAbs = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(entryAbs);
      } else if (
        entry.isFile() &&
        SOURCE_EXTENSIONS.has(path.extname(entry.name))
      ) {
        files.push(path.relative(ROOT_DIR, entryAbs).replace(/\\/g, "/"));
      }
    }
  }

  return files.sort();
}

describe("Security hardening — sanitizeRedirectPath open-redirect defense", () => {
  it("allows safe same-origin paths including queries and hashes", () => {
    expect(sanitizeRedirectPath("/club")).toBe("/club");
    expect(sanitizeRedirectPath("/club/card")).toBe("/club/card");
    expect(sanitizeRedirectPath("/club/wallet?tab=history#top")).toBe(
      "/club/wallet?tab=history#top",
    );
    expect(sanitizeRedirectPath("  /events/clay-coffee?lang=fr  ")).toBe(
      "/events/clay-coffee?lang=fr",
    );
  });

  it("blocks external URLs, protocol-relative paths, backslashes, encoded bypasses, schemes, and control chars", () => {
    const adversarialVectors: Array<string | null | undefined> = [
      null,
      undefined,
      "",
      "   ",
      "https://evil.example",
      "http://evil.example/club",
      "//evil.example",
      "///evil.example",
      "/\\evil.example",
      "\\evil.example",
      "/%2f/evil.example",
      "/%2F%2Fevil.example",
      "/%5cevil.example",
      "/a/..//evil.example",
      "javascript:alert(1)",
      "/javascript:alert(1)",
      "/https://evil.example",
      "/%6a%61%76%61%73%63%72%69%70%74:alert(1)",
      "\n/evil",
      "\r\n/evil",
      "/club\u0000/evil",
      "/club\u007f",
      "/%0a/evil",
      "/%E0%A4%A",
    ];

    for (const vector of adversarialVectors) {
      expect(sanitizeRedirectPath(vector)).toBe("/club");
      expect(sanitizeRedirectPath(vector, "/login")).toBe("/login");
    }
  });
});

describe("Security hardening — PII & token scrubbing (lib/security/pii-scrub.ts)", () => {
  it("redacts FROG tokens, JWTs, Bearer secrets, provider keys, emails, and Moroccan phones from text", () => {
    const jwtHeader = Buffer.from(JSON.stringify({ alg: "HS256" })).toString(
      "base64url",
    );
    const jwtPayload = Buffer.from(
      JSON.stringify({ sub: "1234567890" }),
    ).toString("base64url");
    const jwtSignature = Buffer.from("signature123456").toString("base64url");
    const fakeJwt = [jwtHeader, jwtPayload, jwtSignature].join(".");
    const fakeSbSecret = ["sb", "secret", "demo1234567890abcd"].join("_");
    const fakeSbp = ["sbp", "demo1234567890abcd"].join("_");
    const fakeResend = ["re", "demo1234567890abcd"].join("_");

    const rawLog = [
      "member=frog_m_AbCdEf123456_-",
      "redeem=frog_r_ZyXwVu987654_-",
      "ticket=frog_t_QrStUv456789_-",
      `jwt=${fakeJwt}`,
      "auth=Bearer tok_demo_secret_123",
      `sb=${fakeSbSecret}`,
      `pat=${fakeSbp}`,
      `mailKey=${fakeResend}`,
      "email=alex.morgan@demo.ma",
      "phoneIntl=+212 6 12 34 56 78",
      "phoneAlt=00212700112233",
      "phoneLocal=05 22 33 44 55",
      "phoneMobile=0612345678",
    ].join(" | ");

    const scrubbed = scrubSensitiveText(rawLog);

    expect(scrubbed).not.toContain("frog_m_AbCdEf");
    expect(scrubbed).not.toContain("frog_r_ZyXwVu");
    expect(scrubbed).not.toContain("frog_t_QrStUv");
    expect(scrubbed).not.toContain(jwtHeader);
    expect(scrubbed).not.toContain(fakeJwt);
    expect(scrubbed).not.toContain("tok_demo_secret_123");
    expect(scrubbed).not.toContain(fakeSbSecret);
    expect(scrubbed).not.toContain(fakeSbp);
    expect(scrubbed).not.toContain(fakeResend);
    expect(scrubbed).not.toContain("alex.morgan@demo.ma");
    expect(scrubbed).not.toContain("+212 6 12 34 56 78");
    expect(scrubbed).not.toContain("00212700112233");
    expect(scrubbed).not.toContain("05 22 33 44 55");
    expect(scrubbed).not.toContain("0612345678");

    expect(scrubbed).toContain("[REDACTED_FROG_TOKEN]");
    expect(scrubbed).toContain("[REDACTED_JWT]");
    expect(scrubbed).toContain("[REDACTED_SECRET]");
    expect(scrubbed).toContain("[REDACTED_EMAIL]");
    expect(scrubbed).toContain("[REDACTED_PHONE]");
  });

  it("redacts sensitive object keys, scrubs nested strings/arrays, bounds recursion depth, and detects cycles", () => {
    const apiKeyField = ["api", "key"].join("_");
    const privateKeyField = ["private", "key"].join("_");
    const payload = {
      route: "/club/card",
      headers: {
        authorization: "Bearer raw_header_secret",
        cookie: "sb-auth-token=rawcookie",
        "set-cookie": "session=abc",
      },
      credentials: {
        password: "demo-password-value",
        token: "frog_m_12345",
        secret: "raw-secret",
        [apiKeyField]: "raw-api-val",
        [privateKeyField]: "raw-private-val",
        service_role: "should-be-redacted",
        ip_hash: "abc123",
        token_hash: "def456",
        email: "user@demo.ma",
        phone: "+212612345678",
      },
      events: [
        {
          message: "Failed for member alex@demo.ma at 06 12 34 56 78",
        },
      ],
    };

    const scrubbed = scrubSensitiveData(payload);

    expect(scrubbed.route).toBe("/club/card");
    expect(scrubbed.headers.authorization).toBe("[REDACTED]");
    expect(scrubbed.headers.cookie).toBe("[REDACTED]");
    expect(scrubbed.headers["set-cookie"]).toBe("[REDACTED]");
    expect(scrubbed.credentials.password).toBe("[REDACTED]");
    expect(scrubbed.credentials.token).toBe("[REDACTED]");
    expect(scrubbed.credentials.secret).toBe("[REDACTED]");
    expect(scrubbed.credentials[apiKeyField]).toBe("[REDACTED]");
    expect(scrubbed.credentials[privateKeyField]).toBe("[REDACTED]");
    expect(scrubbed.credentials.service_role).toBe("[REDACTED]");
    expect(scrubbed.credentials.ip_hash).toBe("[REDACTED]");
    expect(scrubbed.credentials.token_hash).toBe("[REDACTED]");
    expect(scrubbed.credentials.email).toBe("[REDACTED]");
    expect(scrubbed.credentials.phone).toBe("[REDACTED]");
    expect(scrubbed.events[0]?.message).toBe(
      "Failed for member [REDACTED_EMAIL] at [REDACTED_PHONE]",
    );

    // Bounded depth truncates past depth 6 to "[REDACTED]"
    const deep: Record<string, unknown> = { leaf: "alex@demo.ma" };
    let cursor = deep;
    for (let i = 0; i < 10; i += 1) {
      const next: Record<string, unknown> = { email: "nested@demo.ma" };
      cursor.nested = next;
      cursor = next;
    }

    const scrubbedDeep = scrubSensitiveData(deep);
    let walk: unknown = scrubbedDeep;
    for (let i = 0; i < 6; i += 1) {
      expect(walk).toBeTypeOf("object");
      walk = (walk as Record<string, unknown>).nested;
    }
    expect(walk).toBe("[REDACTED]");
    expect(JSON.stringify(scrubbedDeep)).not.toContain("alex@demo.ma");
    expect(JSON.stringify(scrubbedDeep)).not.toContain("nested@demo.ma");

    // WeakSet ancestor tracking detects circular references immediately while preserving shared non-circular refs
    const circular: Record<string, unknown> = { note: "test@demo.ma" };
    circular.self = circular;

    const scrubbedCircular = scrubSensitiveData(circular);
    expect(scrubbedCircular.note).toBe("[REDACTED_EMAIL]");
    expect(scrubbedCircular.self).toBe("[Circular]");
    const serialized = JSON.stringify(scrubbedCircular);
    expect(serialized).not.toContain("test@demo.ma");
    expect(serialized).toContain("[REDACTED_EMAIL]");
    expect(serialized).toContain("[Circular]");

    const shared = { note: "shared@demo.ma" };
    const scrubbedDag = scrubSensitiveData({ first: shared, second: shared });
    expect(scrubbedDag.first.note).toBe("[REDACTED_EMAIL]");
    expect(scrubbedDag.second.note).toBe("[REDACTED_EMAIL]");
  });
});

describe("Security hardening — Auth Server Actions error & consent boundaries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("never leaks raw Supabase/PostgreSQL errors from updateProfileAction", async () => {
    getUserMock.mockResolvedValueOnce({
      data: { user: { id: "11111111-1111-4111-8111-111111111111" } },
    });
    fromMock.mockReturnValueOnce({
      update: vi.fn(() => ({
        eq: vi.fn(async () => ({
          error: {
            message:
              'permission denied for relation public.profiles (SQLSTATE 42501)',
          },
        })),
      })),
    });

    const result = await updateProfileAction({
      phone: "06 12 34 56 78",
      preferredLocale: "fr",
    });

    expect(result).toEqual({
      ok: false,
      error: "Unable to update profile. Please try again.",
    });
    expect(JSON.stringify(result)).not.toContain("public.profiles");
    expect(JSON.stringify(result)).not.toContain("SQLSTATE");
    expect(cookieSetMock).not.toHaveBeenCalled();
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("never leaks raw RPC errors from issueMemberQrAction", async () => {
    getUserMock.mockResolvedValueOnce({
      data: { user: { id: "11111111-1111-4111-8111-111111111111" } },
    });
    rpcMock.mockResolvedValueOnce({
      data: null,
      error: {
        message: "function public.issue_member_qr_token() violated constraint",
      },
    });

    const result = await issueMemberQrAction();

    expect(result).toEqual({
      ok: false,
      error: "Unable to generate QR token",
    });
    expect(JSON.stringify(result)).not.toContain("issue_member_qr_token");
    expect(JSON.stringify(result)).not.toContain("constraint");
    expect(toDataURLMock).not.toHaveBeenCalled();
  });

  it("rejects recordRegistrationConsentsAction without acceptTerms or authenticated user", async () => {
    const missingTerms = await recordRegistrationConsentsAction({
      acceptTerms: false,
      marketingEmail: true,
    });
    expect(missingTerms).toEqual({ ok: false });
    expect(fromMock).not.toHaveBeenCalled();

    getUserMock.mockResolvedValueOnce({
      data: { user: null },
    });
    const unauthenticated = await recordRegistrationConsentsAction({
      acceptTerms: true,
      marketingEmail: false,
    });
    expect(unauthenticated).toEqual({ ok: false });
    expect(fromMock).not.toHaveBeenCalled();

    getUserMock.mockResolvedValueOnce({
      data: { user: { id: "11111111-1111-4111-8111-111111111111" } },
    });
    const insertMock = vi.fn(async () => ({ error: null }));
    fromMock.mockReturnValueOnce({ insert: insertMock });

    const valid = await recordRegistrationConsentsAction({
      acceptTerms: true,
      marketingEmail: false,
    });
    expect(valid).toEqual({ ok: true });
    expect(fromMock).toHaveBeenCalledWith("consents");
    expect(insertMock).toHaveBeenCalledTimes(1);
  });
});

describe("Security hardening — Static hygiene & defense-in-depth invariants", () => {
  it("contains zero service_role or SUPABASE_SERVICE_ROLE_KEY usage in application code", () => {
    const appFiles = [
      ...collectSourceFiles("app"),
      ...collectSourceFiles("features"),
      ...collectSourceFiles("components"),
      ...collectSourceFiles("lib"),
    ];

    expect(appFiles.length).toBeGreaterThan(0);

    for (const relPath of appFiles) {
      const content = fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8");
      expect(content, `${relPath} must not reference SUPABASE_SERVICE_ROLE_KEY`).not.toContain(
        "SUPABASE_SERVICE_ROLE_KEY",
      );

      if (relPath === "lib/security/pii-scrub.ts") {
        // pii-scrub only lists "service_role" as a redaction key name, never reads env or creates clients
        expect(content).not.toContain("process.env");
        expect(content).not.toContain("createClient");
      } else {
        expect(content, `${relPath} must not reference service_role`).not.toMatch(
          /\bservice_role\b/i,
        );
      }
    }
  });

  it("contains zero dangerouslySetInnerHTML in app/, features/, and components/", () => {
    const uiFiles = [
      ...collectSourceFiles("app"),
      ...collectSourceFiles("features"),
      ...collectSourceFiles("components"),
    ];

    for (const relPath of uiFiles) {
      const content = fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8");
      expect(content, `${relPath} must not use dangerouslySetInnerHTML`).not.toContain(
        "dangerouslySetInnerHTML",
      );
    }
  });

  it("never uses user_metadata for authorization in protected routes, actions, or domain libs", () => {
    const authzFiles = [
      ...collectSourceFiles("app/actions"),
      ...collectSourceFiles("app/admin"),
      ...collectSourceFiles("app/staff"),
      ...collectSourceFiles("lib/admin"),
      ...collectSourceFiles("lib/staff"),
      ...collectSourceFiles("lib/catalog"),
      ...collectSourceFiles("lib/events"),
      ...collectSourceFiles("lib/merch"),
      ...collectSourceFiles("lib/loyalty"),
    ];

    for (const relPath of authzFiles) {
      const content = fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8");
      expect(content, `${relPath} must not trust user_metadata`).not.toContain(
        "user_metadata",
      );
    }
  });

  it("contains zero direct client writes to protected financial, loyalty, audit, or staff_roles tables", () => {
    const appFiles = [
      ...collectSourceFiles("app"),
      ...collectSourceFiles("features"),
      ...collectSourceFiles("components"),
      ...collectSourceFiles("lib"),
    ];

    const directWritePattern =
      /\.from\(\s*["'`](?:loyalty_accounts|loyalty_ledger|audit_events|staff_roles|sales|refunds)["'`]\s*\)\s*\.\s*(?:insert|update|delete)\b/g;

    for (const relPath of appFiles) {
      const content = fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8");
      expect(
        content,
        `${relPath} must not perform direct writes on protected tables`,
      ).not.toMatch(directWritePattern);
    }
  });

  it("contains zero real secrets or hardcoded credentials in tests/, app/, lib/, and features/", () => {
    const repoFiles = [
      ...collectSourceFiles("tests"),
      ...collectSourceFiles("app"),
      ...collectSourceFiles("lib"),
      ...collectSourceFiles("features"),
    ];

    const realSecretPatterns: Array<{ label: string; pattern: RegExp }> = [
      {
        label: "private key block",
        pattern: new RegExp(
          "-----BEG" +
            "IN (?:RSA |EC |DSA |OPENSSH )?" +
            "PRIVATE " +
            "KEY-----",
        ),
      },
      {
        label: "AWS access key",
        pattern: new RegExp("\\b" + "AK" + "IA[0-9A-Z]{16}\\b"),
      },
      {
        label: "GitHub token",
        pattern: new RegExp(
          "\\b(?:" +
            "gh" +
            "p|" +
            "gh" +
            "o|" +
            "gh" +
            "u|" +
            "gh" +
            "s|" +
            "gh" +
            "r)_[A-Za-z0-9]{20,}\\b",
        ),
      },
      {
        label: "Slack token",
        pattern: new RegExp("\\b" + "xo" + "x[baprs]-[A-Za-z0-9-]{10,}\\b"),
      },
      {
        label: "Stripe live key",
        pattern: new RegExp(
          "\\b(?:" + "sk" + "|" + "rk" + ")" + "_live_" + "[A-Za-z0-9]{16,}\\b",
        ),
      },
      {
        label: "Supabase secret key",
        pattern: new RegExp(
          "\\b" + "sb_" + "secret_" + "[A-Za-z0-9_-]{20,}\\b",
        ),
      },
      {
        label: "Supabase PAT",
        pattern: new RegExp("\\b" + "sb" + "p_" + "[A-Za-z0-9]{20,}\\b"),
      },
      {
        label: "Resend API key",
        pattern: new RegExp("\\b" + "r" + "e_" + "[A-Za-z0-9_]{20,}\\b"),
      },
      {
        label: "hardcoded JWT",
        pattern: new RegExp(
          "\\b" +
            "ey" +
            "J[A-Za-z0-9_-]{15,}\\.[A-Za-z0-9_-]{15,}\\.[A-Za-z0-9_-]{15,}\\b",
        ),
      },
      {
        label: "hardcoded database URI credentials",
        pattern: new RegExp(
          "postgres" + "(?:ql)?://[^:\\s\"']+?:[^@\\s\"']+?@[^\\s\"']+",
          "i",
        ),
      },
    ];

    for (const relPath of repoFiles) {
      const content = fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8");
      for (const { label, pattern } of realSecretPatterns) {
        expect(content, `${relPath} matched ${label}`).not.toMatch(pattern);
      }
    }
  });
});
