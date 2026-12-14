import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/meal-photos/[date]/[mealType]/route";
import { getCurrentUser } from "@/lib/auth/session";
import { getOwnedMealPhoto } from "@/lib/repositories/daily";
import { downloadMealPhoto } from "@/lib/storage";

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/repositories/daily", () => ({ getOwnedMealPhoto: vi.fn() }));
vi.mock("@/lib/storage", () => ({ downloadMealPhoto: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const request = new Request("http://localhost/api/meal-photos/2026-04-12/breakfast");
const params = Promise.resolve({ date: "2026-04-12", mealType: "breakfast" });
const owner = {
  id: "fixture", username: "demo", displayName: null, foodCatalogRevision: "1",
  skipFoodHideConfirmation: false, skipFoodTrashConfirmation: false,
};

beforeEach(() => vi.resetAllMocks());

it("rejects anonymous reads before metadata and storage access", async () => {
  vi.mocked(getCurrentUser).mockResolvedValue(null);
  expect((await GET(request, { params })).status).toBe(401);
  expect(getOwnedMealPhoto).not.toHaveBeenCalled();
  expect(downloadMealPhoto).not.toHaveBeenCalled();
});

it("uses session ownership before asking Storage for a private object", async () => {
  vi.mocked(getCurrentUser).mockResolvedValue(owner);
  vi.mocked(getOwnedMealPhoto).mockResolvedValue(null);
  expect((await GET(request, { params })).status).toBe(404);
  expect(getOwnedMealPhoto).toHaveBeenCalledWith(owner.id, "2026-04-12", "breakfast");
  expect(downloadMealPhoto).not.toHaveBeenCalled();
});

it("serves the owned object with private, no-store headers", async () => {
  vi.mocked(getCurrentUser).mockResolvedValue(owner);
  vi.mocked(getOwnedMealPhoto).mockResolvedValue({ objectPath: "synthetic/fixture.jpg", mimeType: "image/jpeg", mealType: "breakfast", byteSize: 7, width: 1, height: 1 });
  vi.mocked(downloadMealPhoto).mockResolvedValue(new Blob(["fixture"]));
  const response = await GET(request, { params });
  expect(response.status).toBe(200);
  expect(downloadMealPhoto).toHaveBeenCalledWith("synthetic/fixture.jpg");
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
});
