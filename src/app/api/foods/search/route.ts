import { getCurrentUser } from "@/lib/auth/session";
import { initialFoodSuggestions, searchFoodSuggestions } from "@/lib/repositories/foods";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error:"unauthorized" }, { status:401 });
  const query = new URL(request.url).searchParams.get("q") ?? "";
  if (query.length > 120) return Response.json({ error:"query_too_long" }, { status:400 });
  const foods = query ? await searchFoodSuggestions(user.id, query, 20) : await initialFoodSuggestions(user.id);
  return Response.json({ foods }, { headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
}
