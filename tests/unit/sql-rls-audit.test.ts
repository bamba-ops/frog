import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT_DIR = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT_DIR, "supabase", "migrations");
const PGTAP_DIR = path.join(ROOT_DIR, "supabase", "tests", "database");

const EXPECTED_MVP_TABLES = [
  "stores",
  "profiles",
  "consents",
  "staff_roles",
  "memberships",
  "member_qr_tokens",
  "loyalty_rule_versions",
  "loyalty_accounts",
  "rewards",
  "redemption_holds",
  "sales",
  "catalog_categories",
  "catalog_items",
  "catalog_variants",
  "catalog_modifiers",
  "sale_items",
  "refunds",
  "loyalty_ledger",
  "stock_movements",
  "events",
  "event_reservations",
  "event_tickets",
  "audit_events",
] as const;

interface SqlFile {
  name: string;
  content: string;
}

interface ParsedPublicFunction {
  file: string;
  name: string;
  paramTypes: string;
  header: string;
  postStatementBlock: string;
}

function readSqlDirectory(dirPath: string): SqlFile[] {
  const entries = fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
    .map((entry) => entry.name)
    .sort();

  return entries.map((name) => ({
    name,
    content: fs.readFileSync(path.join(dirPath, name), "utf8"),
  }));
}

function normalizeWhitespace(sql: string): string {
  return sql.replace(/\s+/g, " ").trim().toLowerCase();
}

function stripSqlComments(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/--[^\r\n]*/g, "");
}

function extractParamTypes(rawParams: string): string {
  const trimmed = rawParams.trim();
  if (!trimmed) {
    return "";
  }

  return trimmed
    .split(",")
    .map((param) => {
      const withoutDefault = param
        .replace(/\b(?:default|:=|=)\b[\s\S]*$/i, "")
        .trim();
      const withoutMode = withoutDefault
        .replace(/^(?:in|out|inout|variadic)\s+/i, "")
        .trim();
      const withoutName = withoutMode.replace(/^[a-z_][a-z0-9_]*\s+/i, "").trim();
      return normalizeWhitespace(withoutName);
    })
    .join(", ");
}

function parsePublicFunctions(file: SqlFile): ParsedPublicFunction[] {
  const results: ParsedPublicFunction[] = [];
  const fnStartRegex =
    /create\s+or\s+replace\s+function\s+public\.([a-z0-9_]+)\s*\(/gi;

  const matches = [...file.content.matchAll(fnStartRegex)];

  for (let i = 0; i < matches.length; i += 1) {
    const match = matches[i];
    const name = match[1];
    const startIndex = match.index ?? 0;
    const paramsStart = startIndex + match[0].length;

    let depth = 1;
    let cursor = paramsStart;
    while (cursor < file.content.length && depth > 0) {
      const ch = file.content[cursor];
      if (ch === "(") depth += 1;
      else if (ch === ")") depth -= 1;
      cursor += 1;
    }

    const rawParams = file.content.slice(paramsStart, cursor - 1);
    const paramTypes = extractParamTypes(rawParams);

    const asDollarIndex = file.content.indexOf("$$", cursor);
    if (asDollarIndex === -1) {
      throw new Error(`Missing $$ body delimiter for public.${name} in ${file.name}`);
    }

    const endDollarIndex = file.content.indexOf("$$;", asDollarIndex + 2);
    if (endDollarIndex === -1) {
      throw new Error(`Missing $$; body terminator for public.${name} in ${file.name}`);
    }

    const header = file.content.slice(startIndex, asDollarIndex);
    const nextStart =
      i + 1 < matches.length
        ? (matches[i + 1].index ?? file.content.length)
        : file.content.length;
    const postStatementBlock = file.content.slice(endDollarIndex + 3, nextStart);

    results.push({
      file: file.name,
      name,
      paramTypes,
      header,
      postStatementBlock,
    });
  }

  return results;
}

function stripSignupTriggerFunction(sql: string): string {
  return sql.replace(
    /create\s+or\s+replace\s+function\s+private\.handle_new_auth_user\s*\(\s*\)[\s\S]*?\$\$;/gi,
    "",
  );
}

describe("Static SQL & RLS Security Audit (supabase/migrations/*.sql)", () => {
  const migrationFiles = readSqlDirectory(MIGRATIONS_DIR);

  it("loads all expected local SQL migrations including Phase 04 through Phase 13", () => {
    const names = migrationFiles.map((f) => f.name);
    expect(names).toContain("20261202161146_create_core_schemas_and_tables.sql");
    expect(names).toContain("20261202161439_create_rls_policies_and_grants.sql");
    expect(names).toContain("20261202161956_create_transactional_rpcs.sql");
    expect(names).toContain("20261229000000_harden_loyalty_rpcs_idempotency.sql");
    expect(names).toContain("20261229010000_harden_staff_scanner_lookup.sql");
    expect(names).toContain("20261229020000_create_admin_catalog_rpcs.sql");
    expect(names).toContain("20261229030000_harden_event_rpcs.sql");
    expect(names).toContain("20261229040000_create_merch_stock_rpc.sql");
    expect(names).toContain("20261229050000_create_admin_governance_rpcs.sql");
  });

  it("enables Row Level Security on all 23 public MVP tables in 20261202161439", () => {
    const schemaFile = migrationFiles.find(
      (f) => f.name === "20261202161146_create_core_schemas_and_tables.sql",
    );
    const rlsFile = migrationFiles.find(
      (f) => f.name === "20261202161439_create_rls_policies_and_grants.sql",
    );

    expect(schemaFile).toBeDefined();
    expect(rlsFile).toBeDefined();
    if (!schemaFile || !rlsFile) return;

    const createdTables = [
      ...schemaFile.content.matchAll(/create\s+table\s+public\.([a-z0-9_]+)\s*\(/gi),
    ].map((m) => m[1].toLowerCase());

    expect(createdTables).toHaveLength(23);
    for (const table of EXPECTED_MVP_TABLES) {
      expect(createdTables).toContain(table);
    }

    const normalizedRls = normalizeWhitespace(rlsFile.content);
    expect(normalizedRls).toContain(
      "revoke all on all tables in schema public from public, anon, authenticated;",
    );

    for (const table of createdTables) {
      expect(
        normalizedRls,
        `public.${table} must have ENABLE ROW LEVEL SECURITY`,
      ).toContain(`alter table public.${table} enable row level security;`);
    }
  });

  it("hardens every SECURITY DEFINER public RPC with search_path = '', REVOKE from public/anon, and GRANT only to authenticated", () => {
    const allPublicFunctions = migrationFiles.flatMap(parsePublicFunctions);
    const securityDefinerFns = allPublicFunctions.filter((fn) =>
      /\bsecurity\s+definer\b/i.test(fn.header),
    );

    expect(securityDefinerFns.length).toBeGreaterThanOrEqual(22);

    for (const fn of securityDefinerFns) {
      const normalizedHeader = normalizeWhitespace(fn.header);
      const normalizedPost = normalizeWhitespace(fn.postStatementBlock);
      const signature = `public.${fn.name}(${fn.paramTypes})`;

      expect(
        normalizedHeader,
        `${fn.file}: ${signature} must define SET search_path = ''`,
      ).toMatch(/set\s+search_path\s*=\s*''/);

      expect(
        normalizedPost,
        `${fn.file}: ${signature} must revoke all from public, anon`,
      ).toContain(`revoke all on function ${signature} from public, anon;`);

      expect(
        normalizedPost,
        `${fn.file}: ${signature} must grant execute to authenticated`,
      ).toContain(`grant execute on function ${signature} to authenticated;`);

      expect(
        normalizedPost,
        `${fn.file}: ${signature} must never grant execute to anon or public`,
      ).not.toMatch(
        new RegExp(
          `grant\\s+execute\\s+on\\s+function\\s+public\\.${fn.name}\\([^;]*\\)\\s+to\\s+(?:anon|public)\\b`,
          "i",
        ),
      );
    }

    for (const file of migrationFiles) {
      const normalizedSql = normalizeWhitespace(stripSqlComments(file.content));
      expect(
        normalizedSql,
        `${file.name} must never grant execute on a public function to anon or public`,
      ).not.toMatch(
        /grant\s+execute\s+on\s+function\s+public\.[^;]+\bto\s+(?:anon|public)\b/i,
      );
    }
  });

  it("never uses deprecated auth.role() or user_metadata / raw_user_meta_data in RLS policies or RPCs", () => {
    for (const file of migrationFiles) {
      const withoutComments = stripSqlComments(file.content);
      const withoutSignupTrigger = stripSignupTriggerFunction(withoutComments);

      expect(
        withoutSignupTrigger,
        `${file.name} must not use deprecated auth.role()`,
      ).not.toMatch(/\bauth\.role\s*\(/i);

      expect(
        withoutSignupTrigger,
        `${file.name} must not reference user_metadata or raw_user_meta_data outside handle_new_auth_user`,
      ).not.toMatch(/\b(?:raw_)?user_meta_?data\b/i);
    }
  });

  it("enforces append-only UPDATE/DELETE triggers on loyalty_ledger, stock_movements, and audit_events", () => {
    const schemaFile = migrationFiles.find(
      (f) => f.name === "20261202161146_create_core_schemas_and_tables.sql",
    );
    expect(schemaFile).toBeDefined();
    if (!schemaFile) return;

    const normalized = normalizeWhitespace(stripSqlComments(schemaFile.content));

    expect(normalized).toContain("function private.prevent_append_only_mutation()");
    expect(normalized).toContain("using errcode = '55000'");

    for (const immutableTable of [
      "loyalty_ledger",
      "stock_movements",
      "audit_events",
    ] as const) {
      expect(
        normalized,
        `public.${immutableTable} must attach an append-only BEFORE UPDATE OR DELETE trigger`,
      ).toMatch(
        new RegExp(
          `create\\s+trigger\\s+[a-z0-9_]+\\s+before\\s+update\\s+or\\s+delete\\s+on\\s+public\\.${immutableTable}\\s+for\\s+each\\s+row\\s+execute\\s+function\\s+private\\.prevent_append_only_mutation\\(\\)`,
        ),
      );
    }
  });
});

describe("pgTAP Database Test Suite Audit (supabase/tests/database/*.sql)", () => {
  const pgtapFiles = readSqlDirectory(PGTAP_DIR);

  it("includes all three pgTAP suites (01, 02, 03)", () => {
    const names = pgtapFiles.map((f) => f.name);
    expect(names).toContain("01_frog_mvp.test.sql");
    expect(names).toContain("02_loyalty_idempotency_concurrency.test.sql");
    expect(names).toContain("03_admin_catalog_events_merch_security.test.sql");
  });

  it("verifies transactional BEGIN/ROLLBACK wrapping, exact plan(N) count, and synthetic @demo.frog emails only", () => {
    const assertionLineRegex =
      /^\s*select\s+(?:is|isnt|ok|throws_ok|lives_ok|matches|doesnt_match|alike|unalike|cmp_ok|pass|fail)\s*\(/gim;
    const emailRegex = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

    for (const file of pgtapFiles) {
      const stripped = stripSqlComments(file.content).trim();

      expect(
        stripped.toLowerCase().startsWith("begin;"),
        `${file.name} must start with BEGIN;`,
      ).toBe(true);

      expect(
        stripped.toLowerCase().endsWith("rollback;"),
        `${file.name} must end with ROLLBACK;`,
      ).toBe(true);

      expect(
        stripped.toLowerCase(),
        `${file.name} must call select * from finish();`,
      ).toContain("select * from finish();");

      const planMatch = stripped.match(/select\s+plan\s*\(\s*(\d+)\s*\)\s*;/i);
      expect(
        planMatch,
        `${file.name} must declare select plan(N);`,
      ).not.toBeNull();
      if (!planMatch) continue;

      const declaredPlanCount = Number(planMatch[1]);
      const assertions = [...stripped.matchAll(assertionLineRegex)];
      expect(
        assertions.length,
        `${file.name} plan(${declaredPlanCount}) must match exact assertion count`,
      ).toBe(declaredPlanCount);

      const emails = file.content.match(emailRegex) ?? [];
      expect(
        emails.length,
        `${file.name} should define synthetic @demo.frog test users`,
      ).toBeGreaterThan(0);

      for (const email of emails) {
        expect(
          email.toLowerCase().endsWith("@demo.frog"),
          `${file.name} contains non-synthetic email: ${email}`,
        ).toBe(true);
      }
    }
  });
});
