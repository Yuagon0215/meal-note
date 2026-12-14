import "server-only";
import { headers } from "next/headers";

export async function assertSameOrigin(): Promise<void> {
  const h = await headers();
  const origin = h.get("origin");
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!origin || !host) return;
  if (new URL(origin).host !== host) throw new Error("Invalid request origin");
}
