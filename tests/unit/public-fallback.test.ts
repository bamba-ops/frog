import { describe, expect, it, vi } from "vitest";
import {
  getPublicMenuSnapshot,
  type PublicMenuSupabaseClient,
} from "@/lib/catalog/public";
import {
  getPublicEventBySlug,
  getPublicPublishedEvents,
  type EventSupabaseClient,
} from "@/lib/events/server";
import { DRAFT_LOYALTY_RULE_D004 } from "@/lib/loyalty/rules";
import {
  getPublicMerchSnapshot,
  type MerchSupabaseClient,
} from "@/lib/merch/server";

type QueryResult = { data: unknown; error: { message: string } | null };

function createMockQueryBuilder(options: {
  result?: QueryResult;
  rejectWith?: Error;
}) {
  const resolveResult = () => {
    if (options.rejectWith) {
      return Promise.reject(options.rejectWith);
    }
    return Promise.resolve(options.result ?? { data: null, error: null });
  };

  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    in: vi.fn(() => builder),
    not: vi.fn(() => builder),
    contains: vi.fn(() => builder),
    order: vi.fn(() => builder),
    maybeSingle: vi.fn(() => resolveResult()),
    then: (
      onFulfilled?: (value: QueryResult) => unknown,
      onRejected?: (reason: unknown) => unknown,
    ) => resolveResult().then(onFulfilled, onRejected),
  };

  return builder;
}

describe("public queries — graceful offline/network fallback (P14-01E)", () => {
  describe("getPublicPublishedEvents", () => {
    it("returns [] when Supabase returns a query error without throwing or leaking error details", async () => {
      const builder = createMockQueryBuilder({
        result: { data: null, error: { message: "network timeout" } },
      });
      const mockClient = {
        from: vi.fn(() => builder),
      } as unknown as EventSupabaseClient;

      const result = await getPublicPublishedEvents({
        createClient: async () => mockClient,
      });

      expect(result).toEqual([]);
      expect(JSON.stringify(result)).not.toContain("network timeout");
    });

    it("returns [] when createClient rejects with fetch failed", async () => {
      const result = await getPublicPublishedEvents({
        createClient: async () => {
          throw new Error("fetch failed");
        },
      });

      expect(result).toEqual([]);
    });

    it("returns [] when the Supabase query promise rejects with fetch failed", async () => {
      const builder = createMockQueryBuilder({
        rejectWith: new Error("fetch failed"),
      });
      const mockClient = {
        from: vi.fn(() => builder),
      } as unknown as EventSupabaseClient;

      const result = await getPublicPublishedEvents({
        createClient: async () => mockClient,
      });

      expect(result).toEqual([]);
    });
  });

  describe("getPublicEventBySlug", () => {
    it("returns null when Supabase returns a query error without throwing or leaking error details", async () => {
      const builder = createMockQueryBuilder({
        result: { data: null, error: { message: "network timeout" } },
      });
      const mockClient = {
        from: vi.fn(() => builder),
      } as unknown as EventSupabaseClient;

      const result = await getPublicEventBySlug("cupping-gauthier", {
        createClient: async () => mockClient,
      });

      expect(result).toBeNull();
    });

    it("returns null when createClient rejects with fetch failed", async () => {
      const result = await getPublicEventBySlug("cupping-gauthier", {
        createClient: async () => {
          throw new Error("fetch failed");
        },
      });

      expect(result).toBeNull();
    });

    it("returns null when the Supabase query promise rejects with fetch failed", async () => {
      const builder = createMockQueryBuilder({
        rejectWith: new Error("fetch failed"),
      });
      const mockClient = {
        from: vi.fn(() => builder),
      } as unknown as EventSupabaseClient;

      const result = await getPublicEventBySlug("cupping-gauthier", {
        createClient: async () => mockClient,
      });

      expect(result).toBeNull();
    });
  });

  describe("getPublicMenuSnapshot", () => {
    it("returns an empty snapshot when Supabase returns a query error across tables", async () => {
      const builder = createMockQueryBuilder({
        result: { data: null, error: { message: "network timeout" } },
      });
      const mockClient = {
        from: vi.fn(() => builder),
      } as unknown as PublicMenuSupabaseClient;

      const result = await getPublicMenuSnapshot({
        createClient: async () => mockClient,
      });

      expect(result).toEqual({
        categories: [],
        items: [],
        modifiers: [],
      });
      expect(JSON.stringify(result)).not.toContain("network timeout");
    });

    it("returns an empty snapshot when createClient rejects with fetch failed", async () => {
      const result = await getPublicMenuSnapshot({
        createClient: async () => {
          throw new Error("fetch failed");
        },
      });

      expect(result).toEqual({
        categories: [],
        items: [],
        modifiers: [],
      });
    });

    it("returns an empty snapshot when a Supabase query rejects with fetch failed", async () => {
      const builder = createMockQueryBuilder({
        rejectWith: new Error("fetch failed"),
      });
      const mockClient = {
        from: vi.fn(() => builder),
      } as unknown as PublicMenuSupabaseClient;

      const result = await getPublicMenuSnapshot({
        createClient: async () => mockClient,
      });

      expect(result).toEqual({
        categories: [],
        items: [],
        modifiers: [],
      });
    });

    it("tolerates modifiersRes error and still returns valid categories and items", async () => {
      const categoriesBuilder = createMockQueryBuilder({
        result: {
          data: [
            {
              id: 10,
              slug: "signatures",
              scope: "drink",
              name_fr: "Signatures FROG",
              name_en: "FROG Signatures",
              sort_order: 10,
              is_active: true,
            },
          ],
          error: null,
        },
      });
      const itemsBuilder = createMockQueryBuilder({
        result: {
          data: [
            {
              id: 101,
              category_id: 10,
              slug: "pistachio-frog",
              scope: "drink",
              name_fr: "Pistachio Frog",
              name_en: "Pistachio Frog",
              description_fr: "Double espresso, lait, pistache.",
              description_en: "Double espresso, milk, pistachio.",
              price_centimes: 4500,
              status: "published",
              is_available: true,
              is_house_signature: true,
              is_reward_eligible: true,
              tags: ["signature"],
              image_path: null,
              sort_order: 10,
            },
          ],
          error: null,
        },
      });
      const modifiersBuilder = createMockQueryBuilder({
        result: { data: null, error: { message: "network timeout" } },
      });

      const mockClient = {
        from: vi.fn((table: string) => {
          if (table === "catalog_categories") return categoriesBuilder;
          if (table === "catalog_items") return itemsBuilder;
          return modifiersBuilder;
        }),
      } as unknown as PublicMenuSupabaseClient;

      const result = await getPublicMenuSnapshot({
        createClient: async () => mockClient,
      });

      expect(result.categories).toHaveLength(1);
      expect(result.items).toHaveLength(1);
      expect(result.items[0]?.slug).toBe("pistachio-frog");
      expect(result.modifiers).toEqual([]);
    });
  });

  describe("getPublicMerchSnapshot", () => {
    it("returns empty items, null merchReward, and draft D004 rule when Supabase returns a query error", async () => {
      const builder = createMockQueryBuilder({
        result: { data: null, error: { message: "network timeout" } },
      });
      const mockClient = {
        from: vi.fn(() => builder),
      } as unknown as MerchSupabaseClient;

      const result = await getPublicMerchSnapshot({
        createClient: async () => mockClient,
      });

      expect(DRAFT_LOYALTY_RULE_D004.status).toBe("draft");
      expect(result).toEqual({
        items: [],
        merchReward: null,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(result.rule.status).toBe("draft");
      expect(JSON.stringify(result)).not.toContain("network timeout");
    });

    it("returns empty merch fallback with draft rule when createClient rejects with fetch failed", async () => {
      const result = await getPublicMerchSnapshot({
        createClient: async () => {
          throw new Error("fetch failed");
        },
      });

      expect(DRAFT_LOYALTY_RULE_D004.status).toBe("draft");
      expect(result).toEqual({
        items: [],
        merchReward: null,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(result.rule.status).toBe("draft");
    });

    it("returns empty merch fallback with draft rule when a Supabase query rejects with fetch failed", async () => {
      const builder = createMockQueryBuilder({
        rejectWith: new Error("fetch failed"),
      });
      const mockClient = {
        from: vi.fn(() => builder),
      } as unknown as MerchSupabaseClient;

      const result = await getPublicMerchSnapshot({
        createClient: async () => mockClient,
      });

      expect(result).toEqual({
        items: [],
        merchReward: null,
        rule: DRAFT_LOYALTY_RULE_D004,
      });
      expect(result.rule.status).toBe("draft");
    });
  });
});
