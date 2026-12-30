import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isAuthNetworkError } from "@/lib/auth/network-error";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

export async function GET() {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();

    if (error && isAuthNetworkError(error)) {
      return NextResponse.json(
        { status: "network_error" },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    if (data?.user) {
      return NextResponse.json(
        { status: "authenticated" },
        { status: 200, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      { status: "unauthenticated" },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    if (isAuthNetworkError(err)) {
      return NextResponse.json(
        { status: "network_error" },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      { status: "unauthenticated" },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }
}
