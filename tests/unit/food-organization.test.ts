import { expect, it } from "vitest";
import { foodSwipeDirection, inverseCatalogOperation, organizationOperations, shouldConfirmFoodOperation } from "@/lib/food-organization";

it("detects horizontal gestures without treating taps and vertical scrolling as swipes", () => {
  expect(foodSwipeDirection(-65, 10)).toBe("left");
  expect(foodSwipeDirection(48, -8)).toBe("right");
  expect(foodSwipeDirection(-28, 2)).toBeNull();
  expect(foodSwipeDirection(-70, 65)).toBeNull();
});

it("limits official actions and treats confirmation preferences independently", () => {
  expect(organizationOperations("visible", false)).toEqual(["hide"]);
  expect(organizationOperations("hidden", false)).toEqual(["show"]);
  expect(organizationOperations("trash", false)).toEqual([]);
  expect(organizationOperations("hidden", true)).toEqual(["show", "trash"]);
  expect(shouldConfirmFoodOperation("hide", { hide: true, trash: false })).toBe(false);
  expect(shouldConfirmFoodOperation("trash", { hide: true, trash: false })).toBe(true);
  expect(shouldConfirmFoodOperation("restore", { hide: false, trash: false })).toBe(false);
  expect(inverseCatalogOperation.trash).toBe("restore");
});
