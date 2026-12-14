import { describe, expect, it } from "vitest";
import { trustedClientAddress } from "@/lib/auth/rate-limit";

describe("rate-limit client address", () => {
  it("prefers the Vercel-authenticated forwarded address in production", () => {
    const headers = new Headers({
      "x-vercel-forwarded-for":"203.0.113.10",
      "x-forwarded-for":"198.51.100.20",
      "x-real-ip":"192.0.2.30",
    });
    expect(trustedClientAddress(headers, true)).toBe("203.0.113.10");
  });

  it("uses the first valid forwarded address outside Vercel", () => {
    expect(trustedClientAddress(new Headers({ "x-forwarded-for":"198.51.100.20, 10.0.0.1" }), false)).toBe("198.51.100.20");
  });

  it("rejects missing or malformed addresses instead of returning a shared fallback", () => {
    expect(trustedClientAddress(new Headers(), true)).toBeNull();
    expect(trustedClientAddress(new Headers({ "x-vercel-forwarded-for":"unknown" }), true)).toBeNull();
  });
});
