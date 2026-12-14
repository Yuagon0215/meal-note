"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { withDb } from "@/lib/db";
import { authSchema, signupSchema } from "@/lib/schemas";
import { normalizeUsername } from "@/lib/username";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { issueSession, revokeCurrentSession } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security";
import { clearLoginAttempts, consumeSignupAttempt, withAllowedLoginAttempt } from "@/lib/auth/rate-limit";
import { authErrorPath } from "@/lib/auth/errors";
import { todayInAppTimeZone } from "@/lib/date";

export async function signup(formData: FormData) {
  await assertSameOrigin();
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect(authErrorPath("signup", "invalid_signup"));
  const { username, password, displayName, recoveryEmail } = parsed.data;
  const normalized = normalizeUsername(username);
  if (!await consumeSignupAttempt(normalized)) redirect(authErrorPath("signup", "signup_rate_limited"));
  const existing = await withDb((sql) => sql`select 1 from users where normalized_username = ${normalized} limit 1`);
  if (existing.length) redirect(authErrorPath("signup", "duplicate_username"));
  const passwordHash = await hashPassword(password);
  try {
    const [user] = await withDb((sql) => sql<Array<{ id: string }>>`insert into users
      (username, normalized_username, password_hash, display_name, recovery_email, recovery_email_normalized)
      values (${username.trim()}, ${normalized}, ${passwordHash}, ${displayName || null}, ${recoveryEmail || null}, ${recoveryEmail?.toLowerCase() || null}) returning id`);
    await issueSession(user.id);
  } catch (error) {
    if (String(error).includes("normalized_username")) redirect(authErrorPath("signup", "duplicate_username"));
    throw error;
  }
  redirect(`/day/${todayInAppTimeZone()}`);
}

export async function login(formData: FormData) {
  await assertSameOrigin();
  const parsed = authSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect(authErrorPath("login", "invalid_credentials"));
  const normalized = normalizeUsername(parsed.data.username);
  const attempt = await withAllowedLoginAttempt(normalized,(sql)=>sql<Array<{ id: string; passwordHash: string }>>`select id, password_hash as "passwordHash"
    from users where normalized_username = ${normalized} and disabled_at is null limit 1`);
  if (!attempt.allowed) redirect(authErrorPath("login", "login_rate_limited"));
  const rows = attempt.result ?? [];
  const dummy = "$argon2id$v=19$m=19456,t=2,p=1$g7mp8xvClN/vvR62EbwBUQ$yMhqPVrHuVSWlmvukXEXDMO4JWAbqfLoAc8+lLJ8s9M";
  const valid = await verifyPassword(rows[0]?.passwordHash ?? dummy, parsed.data.password).catch(() => false);
  if (!rows[0] || !valid) redirect(authErrorPath("login", "invalid_credentials"));
  // Successful-login cleanup is not on the critical path. The rate limit stays
  // enforced until this response-scoped task removes the counter.
  after(() => clearLoginAttempts(normalized));
  await issueSession(rows[0].id);
  redirect(`/day/${todayInAppTimeZone()}`);
}

export async function logout() {
  await assertSameOrigin();
  await revokeCurrentSession();
  redirect("/login");
}
