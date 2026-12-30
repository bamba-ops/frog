"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertTriangle, Loader2, Lock, RefreshCw, WifiOff } from "lucide-react";
import { FrogLogo } from "@/components/brand/frog-logo";
import { Button } from "@/components/ui/button";
import { NETWORK_UNAVAILABLE_ERROR_CODE } from "@/lib/auth/network-error";
import { sanitizeRedirectPath } from "@/lib/auth/schemas";

export interface NetworkErrorFallbackProps {
  error: Error & { digest?: string };
  reset: () => void;
}

type FallbackState = "checking" | "offline" | "session_expired" | "generic";

type SessionStatusPayload = {
  status?: "authenticated" | "unauthenticated" | "network_error";
};

const AUTO_RESET_COOLDOWN_MS = 5000;
let lastAutoResetAttempt: { key: string; timestamp: number } | null = null;

function isProtectedPath(pathname: string): boolean {
  return (
    pathname === "/club" ||
    pathname.startsWith("/club/") ||
    pathname === "/staff" ||
    pathname.startsWith("/staff/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/protected" ||
    pathname.startsWith("/protected/")
  );
}

function canAttemptAutoReset(attemptKey: string): boolean {
  if (!lastAutoResetAttempt) {
    return true;
  }
  const elapsed = Date.now() - lastAutoResetAttempt.timestamp;
  return !(
    lastAutoResetAttempt.key === attemptKey && elapsed < AUTO_RESET_COOLDOWN_MS
  );
}

function recordAutoResetAttempt(attemptKey: string): void {
  lastAutoResetAttempt = { key: attemptKey, timestamp: Date.now() };
}

export function NetworkErrorFallback({
  error,
  reset,
}: NetworkErrorFallbackProps) {
  const t = useTranslations("network");
  const router = useRouter();
  const pathname = usePathname() ?? "/club";

  const isExplicitNetworkError =
    error?.message === NETWORK_UNAVAILABLE_ERROR_CODE;

  const [state, setState] = useState<FallbackState>(
    isExplicitNetworkError ? "offline" : "checking",
  );
  const [isRetrying, setIsRetrying] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const attemptKey = `${pathname}:${error?.digest ?? error?.message ?? "unknown"}`;

  const verifySessionAndRecover = useCallback(
    async ({ manual }: { manual: boolean }) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const requestId = ++requestIdRef.current;

      if (manual) {
        setIsRetrying(true);
      }

      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setState("offline");
        setIsRetrying(false);
        return;
      }

      try {
        const response = await fetch("/api/auth/session-status", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });

        if (requestId !== requestIdRef.current) {
          return;
        }

        if (response.status === 503 || !response.ok) {
          setState("offline");
          setIsRetrying(false);
          return;
        }

        let data: SessionStatusPayload | null = null;
        try {
          data = (await response.json()) as SessionStatusPayload;
        } catch {
          setState("offline");
          setIsRetrying(false);
          return;
        }

        if (requestId !== requestIdRef.current) {
          return;
        }

        if (data?.status === "network_error") {
          setState("offline");
          setIsRetrying(false);
          return;
        }

        if (data?.status === "unauthenticated") {
          setState(isProtectedPath(pathname) ? "session_expired" : "generic");
          setIsRetrying(false);
          return;
        }

        if (data?.status === "authenticated") {
          if (manual || canAttemptAutoReset(attemptKey)) {
            if (!manual) {
              recordAutoResetAttempt(attemptKey);
            }
            setIsRetrying(false);
            router.refresh();
            reset();
            return;
          }

          setState("generic");
          setIsRetrying(false);
          return;
        }

        setState("offline");
        setIsRetrying(false);
      } catch {
        if (controller.signal.aborted || requestId !== requestIdRef.current) {
          return;
        }
        setState("offline");
        setIsRetrying(false);
      }
    },
    [attemptKey, pathname, reset, router],
  );

  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setState("offline");
    } else {
      void verifySessionAndRecover({ manual: false });
    }

    const handleOffline = () => {
      abortControllerRef.current?.abort();
      setIsRetrying(false);
      setState("offline");
    };

    const handleOnline = () => {
      void verifySessionAndRecover({ manual: false });
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      abortControllerRef.current?.abort();
    };
  }, [verifySessionAndRecover]);

  const safeNext = sanitizeRedirectPath(pathname);
  const loginHref = `/login?next=${encodeURIComponent(safeNext)}`;

  return (
    <div className="flex min-h-[70vh] w-full items-center justify-center bg-frog-cream bg-frog-grid px-4 py-12">
      <div
        role="alert"
        aria-live="assertive"
        className="w-full max-w-md rounded-xl border-2 border-frog-ink bg-frog-paper p-6 shadow-frog sm:p-8"
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <FrogLogo variant="icon" size="md" />
          <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-frog-ink bg-frog-forest px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-frog-cream">
            {state === "offline" && (
              <WifiOff className="h-3.5 w-3.5 text-frog-lime" aria-hidden="true" />
            )}
            {state === "session_expired" && (
              <Lock className="h-3.5 w-3.5 text-frog-lime" aria-hidden="true" />
            )}
            {state === "generic" && (
              <AlertTriangle
                className="h-3.5 w-3.5 text-frog-lime"
                aria-hidden="true"
              />
            )}
            {state === "checking" && (
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-frog-lime"
                aria-hidden="true"
              />
            )}
            <span>FROG CLUB</span>
          </span>
        </div>

        {state === "checking" && (
          <div className="space-y-4 py-2">
            <h1 className="font-display text-2xl font-bold text-frog-ink">
              {t("rechecking")}
            </h1>
            <div className="flex items-center gap-2.5 text-sm text-frog-espresso">
              <Loader2
                className="h-4 w-4 shrink-0 animate-spin text-frog-forest"
                aria-hidden="true"
              />
              <p>{t("fallbackOfflineBody")}</p>
            </div>
          </div>
        )}

        {state === "offline" && (
          <div className="space-y-5">
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-bold text-frog-ink">
                {t("fallbackOfflineTitle")}
              </h1>
              <p className="text-sm leading-relaxed text-frog-espresso">
                {t("fallbackOfflineBody")}
              </p>
            </div>
            <Button
              type="button"
              variant="lime"
              size="lg"
              className="w-full"
              disabled={isRetrying}
              onClick={() => void verifySessionAndRecover({ manual: true })}
            >
              {isRetrying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  {t("rechecking")}
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  {t("retry")}
                </>
              )}
            </Button>
          </div>
        )}

        {state === "session_expired" && (
          <div className="space-y-5">
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-bold text-frog-ink">
                {t("fallbackExpiredTitle")}
              </h1>
              <p className="text-sm leading-relaxed text-frog-espresso">
                {t("fallbackExpiredBody")}
              </p>
            </div>
            <Button asChild variant="lime" size="lg" className="w-full">
              <Link href={loginHref}>{t("signInCta")}</Link>
            </Button>
          </div>
        )}

        {state === "generic" && (
          <div className="space-y-5">
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-bold text-frog-ink">
                {t("fallbackGenericTitle")}
              </h1>
              <p className="text-sm leading-relaxed text-frog-espresso">
                {t("fallbackGenericBody")}
              </p>
            </div>
            <Button
              type="button"
              variant="lime"
              size="lg"
              className="w-full"
              onClick={() => {
                router.refresh();
                reset();
              }}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {t("retry")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
