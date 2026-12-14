import { describe, expect, it } from "vitest";
import { authSchema, signupSchema } from "@/lib/schemas";

describe("authentication input policy", () => {
  it("accepts any password character mix from 5 through 128 characters", () => {
    expect(authSchema.safeParse({ username: "ab", password: "abcde" }).success).toBe(true);
    expect(authSchema.safeParse({ username: "a.b", password: "ab_cd" }).success).toBe(true);
    expect(authSchema.safeParse({ username: "user-1", password: "!@#._" }).success).toBe(true);
    expect(authSchema.safeParse({ username: "user-1", password: "日本語!!" }).success).toBe(true);
    expect(authSchema.safeParse({ username: "user_2", password: "x".repeat(128) }).success).toBe(true);
  });

  it("requires longer new passwords while retaining access for existing users", () => {
    const legacy = { username: "fixture", password: "a".repeat(14) };
    expect(authSchema.safeParse(legacy).success).toBe(true);
    expect(signupSchema.safeParse(legacy).success).toBe(false);
    expect(signupSchema.safeParse({ ...legacy, password: "a".repeat(15) }).success).toBe(true);
  });

  it("rejects undersized and excessive password input", () => {
    expect(authSchema.safeParse({ username: "ab", password: "1234" }).success).toBe(false);
    expect(authSchema.safeParse({ username: "ab", password: "x".repeat(129) }).success).toBe(false);
  });
});
