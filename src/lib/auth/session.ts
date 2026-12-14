import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { withDb } from "@/lib/db";
import { SESSION_ABSOLUTE_DAYS, SESSION_COOKIE_NAME, SESSION_COOKIE_SECURE, SESSION_IDLE_DAYS } from "@/lib/config";
import { createSessionToken, hashSessionToken } from "./session-token";

export type AuthUser = {
  id: string; username: string; displayName: string | null; foodCatalogRevision: string;
  skipFoodHideConfirmation: boolean; skipFoodTrashConfirmation: boolean;
};
const day = 86_400_000;

function cookieOptions(expires: Date) {
  return { httpOnly: true, secure: SESSION_COOKIE_SECURE, sameSite: "lax" as const, path: "/", expires };
}

export async function issueSession(userId: string): Promise<void> {
  const token = createSessionToken();
  const now = new Date();
  const idleExpires = new Date(now.getTime() + SESSION_IDLE_DAYS * day);
  const absoluteExpires = new Date(now.getTime() + SESSION_ABSOLUTE_DAYS * day);
  await withDb((sql) => sql`insert into sessions (user_id, token_hash, idle_expires_at, absolute_expires_at, last_seen_at)
    values (${userId}, ${hashSessionToken(token)}, ${idleExpires}, ${absoluteExpires}, ${now})`);
  // The cookie survives until the absolute limit; the database enforces the rolling idle limit.
  (await cookies()).set(SESSION_COOKIE_NAME, token, cookieOptions(absoluteExpires));
}

export const getCurrentUser = cache(async (): Promise<AuthUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const now = new Date();
  const nextIdle = new Date(now.getTime() + SESSION_IDLE_DAYS * day);
  // Validate and refresh the rolling session in one database transaction. Every
  // authenticated request used to pay for a SELECT followed by a second UPDATE.
  const rows = await withDb((sql) => sql<AuthUser[]>`
    update sessions s set
      idle_expires_at = least(${nextIdle}, s.absolute_expires_at),
      last_seen_at = ${now}
    from users u
    where s.user_id = u.id
      and s.token_hash = ${hashSessionToken(token)}
      and s.revoked_at is null
      and s.idle_expires_at > ${now}
      and s.absolute_expires_at > ${now}
      and u.disabled_at is null
    returning u.id, u.username, u.display_name as "displayName", u.food_catalog_revision::text as "foodCatalogRevision",
      u.skip_food_hide_confirmation as "skipFoodHideConfirmation", u.skip_food_trash_confirmation as "skipFoodTrashConfirmation"`);
  return rows[0] ?? null;
});

export async function revokeCurrentSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE_NAME)?.value;
  if (token) await withDb((sql) => sql`update sessions set revoked_at = now() where token_hash = ${hashSessionToken(token)} and revoked_at is null`);
  jar.delete(SESSION_COOKIE_NAME);
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await withDb((sql) => sql`update sessions set revoked_at = now() where user_id = ${userId} and revoked_at is null`);
}
