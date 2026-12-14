"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { organizeFood, resetFoodConfirmation, undoFoodOrganization } from "@/app/actions/foods";
import { catalogOperations, shouldConfirmFoodOperation, type CatalogOperation, type ConfirmedCatalogOperation, type FoodConfirmationPreferences } from "@/lib/food-organization";

type FoodRequest = { id: string; name: string; operation: CatalogOperation };
type Undo = FoodRequest & { revision: string };
type OrganizationContext = {
  openMenu: string | null;
  setOpenMenu: (id: string | null) => void;
  request: (food: FoodRequest) => void;
  pending: boolean;
  preferences: FoodConfirmationPreferences;
  reset: (operation: ConfirmedCatalogOperation) => void;
};

const context = createContext<OrganizationContext | null>(null);
const completed = { hide: "非表示にしました", show: "再表示しました", trash: "ゴミ箱へ移動しました", restore: "復元しました" };
const confirmation = {
  hide: { title: "この食品を非表示にしますか？", summary: "検索やおすすめから非表示になります。食品の整理から再表示できます。" },
  trash: { title: "この食品をゴミ箱へ移動しますか？", summary: "ゴミ箱から復元できます。過去の食事記録、お気に入り、テンプレートは保持されます。" },
};

export function FoodOrganizationProvider({ children, preferences }: { children: ReactNode; preferences: FoodConfirmationPreferences }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const locked = useRef(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<FoodRequest | null>(null);
  const [skip, setSkip] = useState(false);
  const [pending, setPending] = useState(false);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [notice, setNotice] = useState("");
  const [focusedToast, setFocusedToast] = useState(false);

  useEffect(() => {
    if (confirming && !dialog.current?.open) dialog.current?.showModal();
  }, [confirming]);

  useEffect(() => {
    if ((!notice && !undo) || focusedToast || pending) return;
    const timeout = window.setTimeout(() => {
      setUndo(null);
      setNotice("");
    }, 12_000);
    return () => window.clearTimeout(timeout);
  }, [notice, undo, focusedToast, pending]);

  async function run(operation: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    try {
      await operation();
    } catch {
      setNotice("変更できませんでした。もう一度お試しください。");
    } finally {
      setPending(false);
      locked.current = false;
    }
  }

  function apply(food: FoodRequest, remember: boolean) {
    void run(async () => {
      setUndo(null);
      setFocusedToast(false);
      const result = await organizeFood(food.id, food.operation, remember);
      if (result.status === "changed") {
        setUndo({ ...food, revision: result.revision });
        setNotice(`${food.name}を${completed[food.operation]}`);
      } else if (result.status === "unchanged") {
        setNotice("食品はすでにこの状態です");
      } else {
        setNotice("この食品は変更できませんでした");
      }
    });
  }

  function request(food: FoodRequest) {
    if (locked.current) return;
    if (shouldConfirmFoodOperation(food.operation, preferences)) {
      setSkip(false);
      setConfirming(food);
    } else {
      setOpenMenu(null);
      apply(food, false);
    }
  }

  function reset(operation: ConfirmedCatalogOperation) {
    void run(async () => {
      setUndo(null);
      setFocusedToast(false);
      if (await resetFoodConfirmation(operation)) setNotice("次回から確認を表示します");
    });
  }

  function undoLast() {
    if (!undo) return;
    void run(async () => {
      const result = await undoFoodOrganization(undo.id, undo.operation, undo.revision);
      setUndo(null);
      setFocusedToast(false);
      setNotice(result.status === "changed" ? "元に戻しました"
        : result.status === "stale" ? "食品の状態が更新されています。食品の整理から確認してください。"
        : "元に戻せませんでした。食品の整理から確認してください。");
    });
  }

  const copy = confirming?.operation === "hide" || confirming?.operation === "trash"
    ? confirmation[confirming.operation] : null;

  return <context.Provider value={{ openMenu, setOpenMenu, request, pending, preferences, reset }}>
    {children}
    <dialog ref={dialog} className="food-confirmation" aria-labelledby="food-confirmation-title"
      aria-describedby="food-confirmation-summary" onClose={() => setConfirming(null)}>
      {confirming && copy && <>
        <h2 id="food-confirmation-title">{copy.title}</h2>
        <p><strong>{confirming.name}</strong></p>
        <p id="food-confirmation-summary">{copy.summary}</p>
        <label className="food-confirmation-skip">
          <input type="checkbox" checked={skip} onChange={event => setSkip(event.target.checked)} />
          次回からこの確認を表示しない
        </label>
        <div className="food-confirmation-buttons">
          <button type="button" className="secondary" autoFocus onClick={() => dialog.current?.close()}>キャンセル</button>
          <button type="button" className={confirming.operation === "trash" ? "danger-button" : "primary"} onClick={() => {
            dialog.current?.close();
            setOpenMenu(null);
            apply(confirming, skip);
          }}>{catalogOperations[confirming.operation]}</button>
        </div>
      </>}
    </dialog>
    {notice && <div className="food-organization-toast">
      <p role="status">{notice}</p>
      {undo && <button className="small-button" type="button" disabled={pending}
        onFocus={() => setFocusedToast(true)} onBlur={() => setFocusedToast(false)} onClick={undoLast}>元に戻す</button>}
    </div>}
  </context.Provider>;
}

export function useFoodOrganization() {
  return useContext(context);
}
