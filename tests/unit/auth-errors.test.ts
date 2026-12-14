import { describe, expect, it } from "vitest";
import { AUTH_ERROR_MESSAGES, authErrorMessage, authErrorPath } from "@/lib/auth/errors";

describe("auth error redirects", () => {
  it.each([
    ["signup", "invalid_signup"],
    ["signup", "duplicate_username"],
    ["signup", "signup_rate_limited"],
    ["login", "invalid_credentials"],
    ["login", "login_rate_limited"],
  ] as const)("keeps the %s %s redirect header ASCII-only", (page, code) => {
    const destination = authErrorPath(page, code);
    expect(destination).toMatch(/^\/[a-z]+\?error=[a-z_]+$/);
    expect([...destination].every((character) => character.charCodeAt(0) < 128)).toBe(true);
    expect(authErrorMessage(code)).toBe(AUTH_ERROR_MESSAGES[code]);
  });

  it("does not reflect unknown query text into the Japanese error UI", () => {
    expect(authErrorMessage("constructor")).toBeNull();
    expect(authErrorMessage("<script>alert(1)</script>")).toBeNull();
  });
});
