export const NETWORK_UNAVAILABLE_ERROR_CODE = "FROG_NETWORK_UNAVAILABLE";

export class AuthNetworkUnavailableError extends Error {
  constructor() {
    super(NETWORK_UNAVAILABLE_ERROR_CODE);
    this.name = "AuthNetworkUnavailableError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

const NETWORK_ERROR_CODES = new Set([
  "ENOTFOUND",
  "EAI_AGAIN",
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_SOCKET",
  "ABORT_ERR",
]);

const NETWORK_ERROR_MESSAGE_PATTERNS = [
  "fetch failed",
  "failed to fetch",
  "networkerror",
  "network request failed",
  "load failed",
  "eai_again",
  "enotfound",
  "econnrefused",
  "econnreset",
  "etimedout",
  "socket hang up",
  "offline",
] as const;

const SUPABASE_AUTH_COOKIE_REGEX = /^sb-[a-z0-9_-]+-auth-token(?:\.\d+)?$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function hasNetworkMessage(message: unknown): boolean {
  if (typeof message !== "string" || message.length === 0) {
    return false;
  }
  const normalized = message.toLowerCase();
  return NETWORK_ERROR_MESSAGE_PATTERNS.some((pattern) =>
    normalized.includes(pattern),
  );
}

function hasNetworkCode(code: unknown): boolean {
  if (typeof code !== "string" || code.length === 0) {
    return false;
  }
  return NETWORK_ERROR_CODES.has(code.toUpperCase());
}

/**
 * Returns `true` strictly for connectivity/network failures toward Supabase.
 * Never returns `true` for 4xx HTTP auth errors (e.g. 400/401/403, invalid/expired JWT).
 */
export function isAuthNetworkError(error: unknown): boolean {
  if (!error) {
    return false;
  }

  if (error instanceof AuthNetworkUnavailableError) {
    return true;
  }

  if (
    error instanceof Error &&
    error.message === NETWORK_UNAVAILABLE_ERROR_CODE
  ) {
    return true;
  }

  if (typeof error === "string") {
    return hasNetworkMessage(error);
  }

  if (!isRecord(error)) {
    return false;
  }

  const status = typeof error.status === "number" ? error.status : undefined;

  // Any 4xx HTTP status means the server responded and rejected the request
  // (e.g. invalid/expired JWT or forbidden) — never treat as a network outage.
  if (status !== undefined && status >= 400 && status < 500) {
    return false;
  }

  if (error.name === "AuthRetryableFetchError") {
    return true;
  }

  if (error.__isAuthError === true && status === 0) {
    return true;
  }

  if (status === 0) {
    return true;
  }

  if (hasNetworkCode(error.code)) {
    return true;
  }

  const cause = isRecord(error.cause) ? error.cause : undefined;
  if (cause && hasNetworkCode(cause.code)) {
    return true;
  }

  if (hasNetworkMessage(error.message)) {
    return true;
  }

  if (cause && hasNetworkMessage(cause.message)) {
    return true;
  }

  return false;
}

/**
 * Detects whether the request carries at least one non-empty Supabase auth cookie
 * (single or chunked `.0`, `.1`, ...).
 */
export function hasSupabaseAuthCookie(
  cookies: ReadonlyArray<{ name: string; value?: string }>,
): boolean {
  return cookies.some(
    (cookie) =>
      SUPABASE_AUTH_COOKIE_REGEX.test(cookie.name) &&
      typeof cookie.value === "string" &&
      cookie.value.trim().length > 0,
  );
}
