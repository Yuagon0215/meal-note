import { getCurrentUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security";
import { setFoodFavorite } from "@/lib/repositories/foods";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await assertSameOrigin();
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null) as { favorite?: unknown } | null;
  if (typeof body?.favorite !== "boolean") return Response.json({ error: "invalid_request" }, { status: 400 });
  const { id } = await params;
  const updated = await setFoodFavorite(user.id, id, body.favorite);
  return updated ? Response.json({ favorite: body.favorite }) : Response.json({ error: "not_found" }, { status: 404 });
}
