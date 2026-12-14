export const AUTH_ERROR_MESSAGES = {
  invalid_signup: "入力内容を確認してください",
  duplicate_username: "このユーザーIDは使用されています",
  signup_rate_limited: "しばらく待ってから再試行してください",
  invalid_credentials: "ユーザーIDまたはパスワードが違います",
  login_rate_limited: "しばらく待ってから再試行してください",
} as const;

export type AuthErrorCode = keyof typeof AUTH_ERROR_MESSAGES;

export function authErrorMessage(value?: string): string | null {
  return value && Object.hasOwn(AUTH_ERROR_MESSAGES, value) ? AUTH_ERROR_MESSAGES[value as AuthErrorCode] : null;
}

export function authErrorPath(page: "login" | "signup", code: AuthErrorCode): string {
  return `/${page}?error=${code}`;
}
