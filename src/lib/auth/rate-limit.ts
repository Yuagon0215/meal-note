import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { cookies, headers } from "next/headers";
import { withDb } from "@/lib/db";
import type postgres from "postgres";

type AuthRateLimitKind = "login" | "signup";
type Rule = { limit: number; windowMs: number };
const loginRule = { limit: 10, windowMs: 15 * 60_000 };
const signupIdentityRule = { limit: 5, windowMs: 60 * 60_000 };
const signupAddressRule = { limit: 20, windowMs: 60 * 60_000 };

export function trustedClientAddress(requestHeaders: Pick<Headers, "get">, isVercel = process.env.VERCEL === "1"): string | null {
  const names = isVercel
    ? ["x-vercel-forwarded-for", "x-forwarded-for", "x-real-ip"]
    : ["x-forwarded-for", "x-real-ip"];
  for (const name of names) {
    const value = requestHeaders.get(name)?.split(",")[0]?.trim();
    if (value && isIP(value)) return value;
  }
  return null;
}

async function requestAddress(): Promise<string> {
  const address = trustedClientAddress(await headers());
  if (address) return `ip:${address}`;

  // Never merge clients into a global "unknown" bucket. Use an opaque,
  // HttpOnly per-browser token only when the platform supplies no valid IP.
  const jar = await cookies();
  const name = process.env.NODE_ENV === "production" ? "__Host-meal_rate_limit" : "meal_rate_limit";
  let token = jar.get(name)?.value;
  if (!token || !/^[a-f0-9]{32}$/.test(token)) {
    token = randomBytes(16).toString("hex");
    jar.set(name, token, { httpOnly:true, secure:process.env.NODE_ENV === "production", sameSite:"lax", path:"/" });
  }
  return `client:${token}`;
}

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

async function consumeAttemptQuery(sql: postgres.TransactionSql, kind: AuthRateLimitKind, address: string, discriminator: string, rule: Rule): Promise<boolean> {
  const now = new Date();
  const resetBefore = new Date(now.getTime() - rule.windowMs);
  const blockUntil = new Date(now.getTime() + rule.windowMs);
  const keyHash = digest(`${address}\0${discriminator}`);
  const [row] = await sql<Array<{ blocked: boolean }>>`
    insert into auth_rate_limits(kind,key_hash,attempts,window_started_at)
    values(${kind},${keyHash},1,${now})
    on conflict(kind,key_hash) do update set
      attempts=case when auth_rate_limits.window_started_at < ${resetBefore} then 1 else auth_rate_limits.attempts+1 end,
      window_started_at=case when auth_rate_limits.window_started_at < ${resetBefore} then ${now} else auth_rate_limits.window_started_at end,
      blocked_until=case
        when auth_rate_limits.blocked_until > ${now} then auth_rate_limits.blocked_until
        when auth_rate_limits.window_started_at < ${resetBefore} then null
        when auth_rate_limits.attempts+1 > ${rule.limit} then ${blockUntil}
        else null end
    returning coalesce(blocked_until > ${now},false) as blocked`;
  return !row.blocked;
}

async function consumeAttempt(kind: AuthRateLimitKind, address: string, discriminator: string, rule: Rule): Promise<boolean> {
  return withDb((sql) => consumeAttemptQuery(sql,kind,address,discriminator,rule));
}

export async function consumeSignupAttempt(normalizedUsername: string): Promise<boolean> {
  const address = await requestAddress();
  const addressAllowed = await consumeAttempt("signup", address, "address", signupAddressRule);
  const identityAllowed = await consumeAttempt("signup", address, `identity:${normalizedUsername}`, signupIdentityRule);
  return addressAllowed && identityAllowed;
}

export async function consumeLoginAttempt(normalizedUsername: string): Promise<boolean> {
  return consumeAttempt("login", await requestAddress(), `identity:${normalizedUsername}`, loginRule);
}

export async function withAllowedLoginAttempt<T>(normalizedUsername: string, operation: (sql: postgres.TransactionSql) => Promise<T>): Promise<{ allowed: boolean; result: T | null }> {
  const address = await requestAddress();
  return withDb(async (sql) => {
    const allowed = await consumeAttemptQuery(sql, "login", address, `identity:${normalizedUsername}`, loginRule);
    if (!allowed) return { allowed: false, result: null };
    return { allowed: true, result: await operation(sql) };
  });
}

export async function clearLoginAttempts(normalizedUsername: string): Promise<void> {
  const keyHash = digest(`${await requestAddress()}\0identity:${normalizedUsername}`);
  await withDb((sql) => sql`delete from auth_rate_limits where kind='login' and key_hash=${keyHash}`);
}
