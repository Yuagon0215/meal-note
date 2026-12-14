export const USERNAME_PATTERN = /^[A-Za-z0-9._-]{2,32}$/;

export function normalizeUsername(value: string): string {
  return value.trim().normalize("NFKC").toLowerCase();
}

export function validateUsername(value: string): boolean {
  return USERNAME_PATTERN.test(value.trim().normalize("NFKC"));
}
