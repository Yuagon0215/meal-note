import Link from "next/link";
import { signup } from "@/app/actions/auth";
import { authErrorMessage } from "@/lib/auth/errors";
import { SubmitButton } from "@/components/submit-button";

export const runtime = "nodejs";
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const message = authErrorMessage(error);
  return <main className="auth-page"><section className="auth-card">
    <p className="eyebrow">START SIMPLE</p><h1>記録をはじめる</h1><p className="muted">必要なのはユーザーIDとパスワードだけです。</p>
    {message && <p className="error" role="alert">{message}</p>}
    <form action={signup} className="stack">
      <label>ユーザーID<input name="username" autoComplete="username" required minLength={2} maxLength={32} pattern="[A-Za-z0-9._-]+" /><small>英数字・_・-・.、2〜32文字</small></label>
      <label>パスワード<input name="password" type="password" autoComplete="new-password" required minLength={15} maxLength={128} /><small>15文字以上</small></label>
      <label>表示名 <span className="optional">任意</span><input name="displayName" maxLength={80} /></label>
      <label>復旧用メール <span className="optional">任意・未確認</span><input name="recoveryEmail" type="email" autoComplete="email" /></label>
      <SubmitButton className="primary" pendingLabel="作成中…">アカウントを作成</SubmitButton>
    </form><p className="auth-link">すでに登録済みですか？ <Link href="/login">ログイン</Link></p>
  </section></main>;
}
