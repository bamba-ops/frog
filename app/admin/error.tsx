"use client";

import { NetworkErrorFallback } from "@/components/layout/network-error-fallback";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <NetworkErrorFallback error={error} reset={reset} />;
}
