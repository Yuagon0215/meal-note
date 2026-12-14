import { describe, expect, it } from "vitest";
import { createSessionToken, hashSessionToken } from "@/lib/auth/session-token";
describe("session token", () => { it("creates random tokens and stores a one-way digest", () => { const a=createSessionToken(), b=createSessionToken(); expect(a).not.toBe(b); expect(Buffer.byteLength(hashSessionToken(a))).toBe(32); expect(hashSessionToken(a).toString("hex")).not.toContain(a); }); });
