import { describe, expect, it } from "vitest";

describe("FROG workspace sanity check", () => {
  it("runs unit tests with strict TypeScript", () => {
    const currency = "MAD";
    expect(currency).toBe("MAD");
  });
});
