"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, Lock, RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sanitizeRedirectPath } from "@/lib/auth/schemas";

type NetworkBannerState =
  | "online"
  | "offline"
  | "rechecking"
  | "session_expired";

type SessionStatusPayload = {
  status?: "authenticated" | "unauthenticated" | "network_error";
};

function isProtectedRoute(pathname: string): boolean {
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

function isAuthRoute(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname === "/register" ||
    pathname.startsWith("/register/")
  );
}

export function NetworkStatusBanner() {
  const t = useTranslations("network");
  const router = useRouter();
  const pathname = usePathname() ?? "/";

  const [status, setStatus] = useState<NetworkBannerState>("online");
  const pathnameRef = useRef(pathname);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    pathnameRef.current = pathname;
    if (isAuthRoute(pathname)) {
      abortControllerRef.current?.abort();
      const isOffline =
        typeof navigator !== "undefined" && navigator.onLine === false;
      setStatus(isOffline ? "offline" : "online");
    }
  }, [pathname]);

  const checkSessionStatus = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const requestId = ++requestIdRef.current;

    setStatus("rechecking");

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
        setStatus("offline");
        return;
      }

      let data: SessionStatusPayload | null = null;
      try {
        data = (await response.json()) as SessionStatusPayload;
      } catch {
        setStatus("offline");
        return;
      }

      if (requestId !== requestIdRef.current) {
        return;
      }

      if (data?.status === "network_error") {
        setStatus("offline");
        return;
      }

      if (data?.status === "authenticated") {
        setStatus("online");
        router.refresh();
        return;
      }

      if (data?.status === "unauthenticated") {
        if (isProtectedRoute(pathnameRef.current)) {
          setStatus("session_expired");
        } else {
          setStatus("online");
        }
        return;
      }

      setStatus("offline");
    } catch {
      if (controller.signal.aborted || requestId !== requestIdRef.current) {
        return;
      }
      setStatus("offline");
    }
  }, [router]);

  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setStatus("offline");
    }

    const handleOffline = () => {
      abortControllerRef.current?.abort();
      setStatus("offline");
    };

    const handleOnline = () => {
      void checkSessionStatus();
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      abortControllerRef.current?.abort();
    };
  }, [checkSessionStatus]);

  if (status === "online") {
    return null;
  }

  const safeNext = sanitizeRedirectPath(pathname);
  const loginHref = `/login?next=${encodeURIComponent(safeNext)}`;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="sticky top-0 z-50 w-full border-b-2 border-frog-ink bg-frog-forest text-frog-cream shadow-frog-sm"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-start gap-2.5 sm:items-center">
          {status === "offline" && (
            <>
              <WifiOff
                className="mt-0.5 h-4 w-4 shrink-0 text-frog-lime sm:mt-0"
                aria-hidden="true"
              />
              <p className="text-sm font-medium leading-snug text-frog-cream">
                {t("offlineBanner")}
              </p>
            </>
          )}

          {status === "rechecking" && (
            <>
              <Loader2
                className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-frog-lime sm:mt-0"
                aria-hidden="true"
              />
              <p className="text-sm font-medium leading-snug text-frog-cream">
                {t("rechecking")}
              </p>
            </>
          )}

          {status === "session_expired" && (
            <>
              <Lock
                className="mt-0.5 h-4 w-4 shrink-0 text-frog-lime sm:mt-0"
                aria-hidden="true"
              />
              <p className="text-sm font-medium leading-snug text-frog-cream">
                {t("sessionExpiredBanner")}
              </p>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {status === "offline" && (
            <Button
              type="button"
              variant="lime"
              size="sm"
              className="min-h-9 w-full sm:w-auto"
              onClick={() => void checkSessionStatus()}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              {t("retry")}
            </Button>
          )}

          {status === "rechecking" && (
            <Button
              type="button"
              variant="lime"
              size="sm"
              className="min-h-9 w-full sm:w-auto"
              disabled
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              {t("retry")}
            </Button>
          )}

          {status === "session_expired" && (
            <Button
              asChild
              variant="lime"
              size="sm"
              className="min-h-9 w-full sm:w-auto"
            >
              <Link href={loginHref}>{t("signInCta")}</Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
