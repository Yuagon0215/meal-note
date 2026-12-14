export function actionErrorPath(path: string, message: string): string {
  return `${path}?error=${encodeURIComponent(message)}`;
}
