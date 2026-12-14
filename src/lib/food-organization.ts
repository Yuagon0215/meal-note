export const catalogViews = ["own", "visible", "hidden", "trash"] as const;
export type CatalogView = (typeof catalogViews)[number];
export type CatalogState = Exclude<CatalogView, "own">;
export type CatalogOperation = "hide" | "show" | "trash" | "restore";
export type ConfirmedCatalogOperation = "hide" | "trash";
export type FoodConfirmationPreferences = Record<ConfirmedCatalogOperation, boolean>;

export const inverseCatalogOperation: Record<CatalogOperation, CatalogOperation> = {
  hide: "show", show: "hide", trash: "restore", restore: "trash",
};

export function shouldConfirmFoodOperation(operation: CatalogOperation, preferences: FoodConfirmationPreferences) {
  return (operation === "hide" || operation === "trash") && !preferences[operation];
}

export const catalogLabels = { own: "自分で登録", visible: "表示中", hidden: "非表示", trash: "ゴミ箱" } as const;
export const catalogOperations = { hide: "非表示にする", show: "再表示", trash: "ゴミ箱へ移動", restore: "復元" } as const;

export function organizationOperations(state: CatalogState, own: boolean): CatalogOperation[] {
  if (state === "trash") return own ? ["restore"] : [];
  const visibility = state === "hidden" ? "show" : "hide";
  return own ? [visibility, "trash"] : [visibility];
}

export function foodSwipeDirection(horizontal: number, vertical: number): "left" | "right" | null {
  if (Math.abs(horizontal) < 44 || Math.abs(horizontal) < Math.abs(vertical) * 1.5) return null;
  return horizontal < 0 ? "left" : "right";
}
