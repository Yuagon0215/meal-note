import { describe, expect, it } from "vitest";
import { normalizeUsername, validateUsername } from "@/lib/username";
describe("username", () => {
  it("normalizes case, whitespace and NFKC", () => expect(normalizeUsername(" ＴｅｓｔＵｓｅｒ ")).toBe("testuser"));
  it("treats case variants as the same account", () => expect(new Set(["TestUser","testuser","TESTUSER"].map(normalizeUsername)).size).toBe(1));
  it("accepts 2-32 ASCII letters, digits, dot, underscore and hyphen", () => {
    for (const username of ["aa", "a.b", "a-b", "a_b", "0319_", "test.user-01"]) expect(validateUsername(username)).toBe(true);
  });
  it("rejects disallowed characters and invalid lengths", () => {
    for (const username of ["a b", "a/b", "a?b", "食事記録", "a", "x".repeat(33)]) expect(validateUsername(username)).toBe(false);
  });
});
