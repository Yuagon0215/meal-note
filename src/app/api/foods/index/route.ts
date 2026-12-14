import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getFoodSearchIndex } from "@/lib/repositories/foods";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error:"unauthorized" }, { status:401 });
  const foods = await getFoodSearchIndex(user.id);
  return NextResponse.json({ foods }, {
    headers: {
      "Cache-Control":"private, no-store",
      "Vary":"Cookie",
    },
  });
}
