const MAX_SCRUB_DEPTH = 6;

const FROG_TOKEN_REGEX = /\bfrog_[mrt]_[A-Za-z0-9_-]+/g;
const BEARER_TOKEN_REGEX = /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi;
const SUPABASE_SECRET_REGEX = new RegExp(
  ["\\b", "sb_", "secret_[A-Za-z0-9_-]+"].join(""),
  "g",
);
const SUPABASE_PAT_REGEX = new RegExp(
  ["\\b", "sb", "p_[A-Za-z0-9_-]+"].join(""),
  "g",
);
const RESEND_KEY_REGEX = new RegExp(
  ["\\b", "r", "e_[A-Za-z0-9_-]{6,}"].join(""),
  "g",
);
const JWT_REGEX = new RegExp(
  ["\\b", "ey", "J[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+(?:\\.[A-Za-z0-9_-]+)?"].join(
    "",
  ),
  "g",
);
const EMAIL_REGEX = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const MA_INTL_PHONE_REGEX =
  /(?<!\d)(?:\+212|00212)(?:[\s.-]?\(0\)[\s.-]?|[\s.-]?)[5-7](?:[\s.-]?\d){8}(?!\d)/g;
const MA_LOCAL_PHONE_REGEX = /(?<!\d)0[5-7](?:[\s.-]?\d){8}(?!\d)/g;

const SENSITIVE_KEY_EXACT = new Set([
  "password",
  "token",
  "secret",
  "api_key",
  "private_key",
  "authorization",
  "cookie",
  "set-cookie",
  "ip_hash",
  "token_hash",
  "email",
  "phone",
  "service_role",
]);

const SENSITIVE_KEY_PATTERN =
  /(?:^|[_-])(password|token|secret|api_key|private_key|authorization|cookie|ip_hash|token_hash|email|phone|service_role)(?:$|[_-])|set-cookie/i;

function isSensitiveKey(key: string): boolean {
  const lower = key.toLowerCase();
  if (SENSITIVE_KEY_EXACT.has(lower)) {
    return true;
  }
  const snakeNormalized = key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase();
  return (
    SENSITIVE_KEY_EXACT.has(snakeNormalized) ||
    SENSITIVE_KEY_PATTERN.test(snakeNormalized)
  );
}

/**
 * Redacts FROG opaque tokens, JWTs, API secrets, emails, and Moroccan phone numbers from text.
 */
export function scrubSensitiveText(input: string): string {
  return input
    .replace(FROG_TOKEN_REGEX, "[REDACTED_FROG_TOKEN]")
    .replace(BEARER_TOKEN_REGEX, "[REDACTED_SECRET]")
    .replace(SUPABASE_SECRET_REGEX, "[REDACTED_SECRET]")
    .replace(SUPABASE_PAT_REGEX, "[REDACTED_SECRET]")
    .replace(RESEND_KEY_REGEX, "[REDACTED_SECRET]")
    .replace(JWT_REGEX, "[REDACTED_JWT]")
    .replace(EMAIL_REGEX, "[REDACTED_EMAIL]")
    .replace(MA_INTL_PHONE_REGEX, "[REDACTED_PHONE]")
    .replace(MA_LOCAL_PHONE_REGEX, "[REDACTED_PHONE]");
}

function scrubSensitiveDataInternal<T>(
  value: T,
  depth: number,
  ancestors: WeakSet<object>,
): T {
  if (typeof value === "string") {
    return scrubSensitiveText(value) as unknown as T;
  }

  if (value === null || typeof value !== "object") {
    return value;
  }

  if (value instanceof Date || value instanceof RegExp) {
    return value;
  }

  if (ancestors.has(value)) {
    return "[Circular]" as unknown as T;
  }

  if (depth >= MAX_SCRUB_DEPTH) {
    return "[REDACTED]" as unknown as T;
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: scrubSensitiveText(value.message),
    } as unknown as T;
  }

  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item) =>
        scrubSensitiveDataInternal(item, depth + 1, ancestors),
      ) as unknown as T;
    }

    const scrubbed: Record<string, unknown> = {};
    for (const [key, entryValue] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (isSensitiveKey(key)) {
        scrubbed[key] = "[REDACTED]";
      } else {
        scrubbed[key] = scrubSensitiveDataInternal(
          entryValue,
          depth + 1,
          ancestors,
        );
      }
    }

    return scrubbed as T;
  } finally {
    ancestors.delete(value);
  }
}

/**
 * Recursively scrubs sensitive keys and PII strings with bounded recursion depth and cycle detection.
 */
export function scrubSensitiveData<T>(value: T, depth = 0): T {
  return scrubSensitiveDataInternal(value, depth, new WeakSet<object>());
}
