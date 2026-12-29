import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

interface IcuPlaceholderSignature {
  name: string;
  format: string;
  selectors: string[];
}

function loadMessages(locale: "fr" | "en"): Record<string, JsonValue> {
  const filePath = path.resolve(process.cwd(), "messages", `${locale}.json`);
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw) as Record<string, JsonValue>;
}

function isPlainObject(value: JsonValue): value is { [key: string]: JsonValue } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Splits a top-level ICU expression `{...}` into its balanced inner blocks
 * and extracts variable names + plural/select branch selectors without false
 * positives on translated branch copy.
 */
function extractTopLevelBraceBlocks(input: string): string[] {
  const blocks: string[] = [];
  let depth = 0;
  let start = -1;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === "'") {
      // Skip ICU escaped literal `'...'` or doubled `''`
      if (i + 1 < input.length && input[i + 1] === "'") {
        i += 1;
        continue;
      }
      const nextQuote = input.indexOf("'", i + 1);
      if (nextQuote !== -1) {
        i = nextQuote;
        continue;
      }
    }

    if (ch === "{") {
      if (depth === 0) {
        start = i + 1;
      }
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0 && start !== -1) {
        blocks.push(input.slice(start, i));
        start = -1;
      }
    }
  }

  return blocks;
}

function splitTopLevelCommas(block: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;

  for (let i = 0; i < block.length; i += 1) {
    const ch = block[i];
    if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
    } else if (ch === "," && depth === 0) {
      parts.push(block.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(block.slice(start));
  return parts;
}

function extractBranchSelectorsAndNestedIcu(
  branchesSource: string,
  out: IcuPlaceholderSignature[],
): string[] {
  const selectors: string[] = [];
  let i = 0;

  while (i < branchesSource.length) {
    while (i < branchesSource.length && /\s/.test(branchesSource[i])) {
      i += 1;
    }
    if (i >= branchesSource.length) {
      break;
    }

    const braceIdx = branchesSource.indexOf("{", i);
    if (braceIdx === -1) {
      break;
    }

    const selector = branchesSource.slice(i, braceIdx).trim();
    if (selector) {
      selectors.push(selector);
    }

    let depth = 0;
    let end = braceIdx;
    while (end < branchesSource.length) {
      if (branchesSource[end] === "{") {
        depth += 1;
      } else if (branchesSource[end] === "}") {
        depth -= 1;
        if (depth === 0) {
          break;
        }
      }
      end += 1;
    }

    const branchBody = branchesSource.slice(braceIdx + 1, end);
    out.push(...extractIcuSignatures(branchBody));
    i = end + 1;
  }

  return selectors.sort();
}

function extractIcuSignatures(message: string): IcuPlaceholderSignature[] {
  const signatures: IcuPlaceholderSignature[] = [];
  const blocks = extractTopLevelBraceBlocks(message);

  for (const block of blocks) {
    const parts = splitTopLevelCommas(block);
    const name = parts[0]?.trim() ?? "";
    const format = parts[1]?.trim() ?? "simple";

    if (
      parts.length >= 3 &&
      (format === "plural" || format === "select" || format === "selectordinal")
    ) {
      const rest = parts.slice(2).join(",");
      const selectors = extractBranchSelectorsAndNestedIcu(rest, signatures);
      signatures.push({ name, format, selectors });
    } else {
      signatures.push({ name, format, selectors: [] });
    }
  }

  return signatures.sort((a, b) =>
    `${a.name}:${a.format}:${a.selectors.join("|")}`.localeCompare(
      `${b.name}:${b.format}:${b.selectors.join("|")}`,
    ),
  );
}

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const ALLOWED_SYNTHETIC_EMAILS = new Set([
  "vous@casablanca.ma",
  "you@casablanca.ma",
]);

const REAL_FILE_NAME_PATTERN =
  /(?:\/Users\/|\/home\/|[A-Za-z]:\\|\b[\w-]+\.(?:png|jpe?g|webp|svg|gif|ico|pdf|env|sql|tsx?|jsx?|mjs|cjs|md|csv|xlsx)\b|(?:^|[\s"'`])\.env(?:\.[\w-]+)?\b)/i;

interface LeafStringEntry {
  path: string;
  fr: string;
  en: string;
}

function assertStructuralParity(
  frNode: JsonValue,
  enNode: JsonValue,
  currentPath: string,
  leaves: LeafStringEntry[],
): void {
  if (Array.isArray(frNode) || Array.isArray(enNode)) {
    expect(Array.isArray(frNode), `${currentPath}: FR must be an array`).toBe(
      true,
    );
    expect(Array.isArray(enNode), `${currentPath}: EN must be an array`).toBe(
      true,
    );
    const frArr = frNode as JsonValue[];
    const enArr = enNode as JsonValue[];
    expect(
      enArr.length,
      `${currentPath}: array length mismatch (FR=${frArr.length}, EN=${enArr.length})`,
    ).toBe(frArr.length);

    for (let idx = 0; idx < frArr.length; idx += 1) {
      assertStructuralParity(
        frArr[idx],
        enArr[idx],
        `${currentPath}[${idx}]`,
        leaves,
      );
    }
    return;
  }

  if (isPlainObject(frNode) || isPlainObject(enNode)) {
    expect(
      isPlainObject(frNode),
      `${currentPath}: FR must be an object`,
    ).toBe(true);
    expect(
      isPlainObject(enNode),
      `${currentPath}: EN must be an object`,
    ).toBe(true);
    const frObj = frNode as { [key: string]: JsonValue };
    const enObj = enNode as { [key: string]: JsonValue };

    const frKeys = Object.keys(frObj).sort();
    const enKeys = Object.keys(enObj).sort();
    expect(
      enKeys,
      `${currentPath}: object keys differ between FR and EN`,
    ).toEqual(frKeys);

    for (const key of frKeys) {
      const nextPath = currentPath ? `${currentPath}.${key}` : key;
      assertStructuralParity(frObj[key], enObj[key], nextPath, leaves);
    }
    return;
  }

  expect(
    typeof enNode,
    `${currentPath}: primitive type mismatch`,
  ).toBe(typeof frNode);

  if (typeof frNode === "string" && typeof enNode === "string") {
    leaves.push({ path: currentPath, fr: frNode, en: enNode });
    return;
  }

  expect(enNode, `${currentPath}: non-string primitive value mismatch`).toBe(
    frNode,
  );
}

describe("i18n FR/EN messages parity (messages/fr.json & messages/en.json)", () => {
  const frMessages = loadMessages("fr");
  const enMessages = loadMessages("en");
  const leaves: LeafStringEntry[] = [];

  assertStructuralParity(frMessages, enMessages, "", leaves);

  it("has 100% structural key and array-length parity between FR and EN", () => {
    expect(leaves.length).toBeGreaterThan(100);
  });

  it("contains zero empty or whitespace-only translated strings", () => {
    for (const entry of leaves) {
      expect(
        entry.fr.trim().length,
        `FR empty string at ${entry.path}`,
      ).toBeGreaterThan(0);
      expect(
        entry.en.trim().length,
        `EN empty string at ${entry.path}`,
      ).toBeGreaterThan(0);
    }
  });

  it("preserves identical ICU interpolation variables and plural selectors across FR and EN", () => {
    for (const entry of leaves) {
      const frIcu = extractIcuSignatures(entry.fr);
      const enIcu = extractIcuSignatures(entry.en);

      expect(
        enIcu,
        `ICU variable mismatch at ${entry.path}: FR=${JSON.stringify(entry.fr)} vs EN=${JSON.stringify(entry.en)}`,
      ).toEqual(frIcu);
    }
  });

  it("contains zero real filenames, OS paths, or real email addresses", () => {
    for (const entry of leaves) {
      for (const [locale, text] of [
        ["fr", entry.fr],
        ["en", entry.en],
      ] as const) {
        const emailMatches = text.match(EMAIL_PATTERN) ?? [];
        for (const email of emailMatches) {
          expect(
            ALLOWED_SYNTHETIC_EMAILS.has(email.toLowerCase()),
            `Unexpected real email "${email}" in ${locale} at ${entry.path}`,
          ).toBe(true);
        }

        expect(
          REAL_FILE_NAME_PATTERN.test(text),
          `Unexpected file path or filename in ${locale} at ${entry.path}: ${text}`,
        ).toBe(false);
      }
    }
  });
});
