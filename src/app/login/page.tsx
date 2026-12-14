import Link from "next/link";
import { login } from "@/app/actions/auth";
import { authErrorMessage } from "@/lib/auth/errors";
import { SubmitButton } from "@/components/submit-button";

export const runtime = "nodejs";
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const message = authErrorMessage(error);
  return <main className="auth-page"><section className="auth-card">
    <p className="eyebrow">MEAL NOTE</p><h1>継続が、身体をつくる。</h1><p className="muted">毎日の食事をシンプルに記録。</p>
    {message && <p className="error" role="alert">{message}</p>}
    <form action={login} className="stack">
      <label>ユーザーID<input name="username" autoComplete="username" required minLength={2} maxLength={32} /></label>
      <label>パスワード<input name="password" type="password" autoComplete="current-password" required minLength={5} maxLength={128} /></label>
      <SubmitButton className="primary" pendingLabel="ログイン中…">ログイン</SubmitButton>
    </form><p className="auth-link">初めてですか？ <Link href="/signup">アカウントを作成</Link></p>
  </section></main>;
}
