import { describe, expect, expectTypeOf, it } from "vitest";
import type { Database, Tables } from "@/lib/supabase/database.types";

describe("Generated Supabase Database types", () => {
  it("exposes typed MVP tables and transactional RPCs", () => {
    expectTypeOf<Tables<"catalog_items">["price_centimes"]>().toEqualTypeOf<number | null>();
    expectTypeOf<Tables<"loyalty_accounts">["points_available"]>().toEqualTypeOf<number>();
    expectTypeOf<
      Database["public"]["Functions"]["record_verified_sale"]["Args"]["p_eligible_cafe_centimes"]
    >().toEqualTypeOf<number>();

    expect(true).toBe(true);
  });
});
