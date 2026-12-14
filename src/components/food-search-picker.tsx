"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useFoodSearchIndex } from "@/components/food-search-index-provider";
import { FoodSwipeRow } from "@/components/food-organization-controls";
import { searchFoodIndex } from "@/lib/client-food-search";
import { availableUnits, defaultAvailableUnit } from "@/lib/food-units";
import type { FoodSuggestion } from "@/types/domain";

function nutrition(food: FoodSuggestion): string {
  return `${food.basisQuantity}${food.basisUnit} · ${Math.round(food.calories)} kcal · P ${food.proteinG} / F ${food.fatG} / C ${food.carbsG}`;
}

const groupLabels = { favorite: "お気に入り", recent: "最近使った食品", featured: "おすすめ", search: "検索結果" } as const;

type PickerProps = { initialFoods: FoodSuggestion[]; quantityInputId: string; unitInputId: string };

export function FoodSearchPicker(props: PickerProps) {
  const { scope } = useFoodSearchIndex();
  return <FoodSearchPickerContent key={scope} {...props} />;
}

function FoodSearchPickerContent({ initialFoods, quantityInputId, unitInputId }: PickerProps) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [foods, setFoods] = useState(initialFoods);
  const [selected, setSelected] = useState<FoodSuggestion | null>(initialFoods[0] ?? null);
  const [status, setStatus] = useState<"idle"|"loading"|"error">("idle");
  const [ready, setReady] = useState(false);
  const [pendingFavoriteIds, setPendingFavoriteIds] = useState<Set<string>>(new Set());
  const activeQuery = useRef("");
  const { foods:indexFoods, updateFavorite:updateIndexedFavorite } = useFoodSearchIndex();
  const visibleFoods = query && indexFoods ? searchFoodIndex(indexFoods, query) : foods;
  const visibleStatus = query && indexFoods ? "idle" : status;

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setReady(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    activeQuery.current = query;
    if (!query) return;
    if (indexFoods) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setStatus("loading");
      try {
        const response = await fetch(`/api/foods/search?q=${encodeURIComponent(query)}`, { signal:controller.signal });
        if (!response.ok) throw new Error("search failed");
        const data = await response.json() as { foods:FoodSuggestion[] };
        if (activeQuery.current === query) { setFoods(data.foods); setStatus("idle"); }
      } catch (error) {
        if ((error as Error).name !== "AbortError") setStatus("error");
      }
    }, 120);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [indexFoods, initialFoods, query]);

  async function toggleFavorite(food: FoodSuggestion) {
    if (pendingFavoriteIds.has(food.id)) return;
    setPendingFavoriteIds((current) => new Set(current).add(food.id));
    const favorite = !food.isFavorite;
    try {
      const response = await fetch(`/api/foods/${food.id}/favorite`, { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({ favorite }) });
      if (!response.ok) { setStatus("error"); return; }
      setFoods((current) => current.map((item) => item.id === food.id ? { ...item, isFavorite:favorite } : item));
      setSelected((current) => current?.id === food.id ? { ...current, isFavorite:favorite } : current);
      updateIndexedFavorite(food.id, favorite);
    } finally {
      setPendingFavoriteIds((current) => { const next = new Set(current); next.delete(food.id); return next; });
    }
  }

  function chooseAmount(quantity:number, unit:string) {
    const quantityInput = document.getElementById(quantityInputId) as HTMLInputElement | null;
    const unitInput = document.getElementById(unitInputId) as HTMLInputElement | HTMLSelectElement | null;
    if (quantityInput) quantityInput.value = String(quantity);
    if (unitInput) unitInput.value = unit;
  }

  return <fieldset className="food-picker" data-search-ready={ready ? "true" : "false"}>
    <legend>食品</legend>
    <input type="hidden" name="foodId" value={selected?.id ?? ""} required />
    <label htmlFor={`${id}-search`}>食品を検索
      <input id={`${id}-search`} type="search" value={query} onChange={(event) => {
        const nextQuery = event.target.value;
        setQuery(nextQuery);
        if (!nextQuery) { setFoods(initialFoods); setStatus("idle"); }
        else if (!indexFoods) setFoods(searchFoodIndex(initialFoods.map((food) => ({
          ...food,
          normalizedDisplayName:food.displayName.normalize("NFKC").toLowerCase(),
          normalizedOfficialName:food.officialName?.normalize("NFKC").toLowerCase() ?? null,
          normalizedAliases:[], searchPriority:0,
        })), nextQuery));
      }}
        placeholder="白米、鶏むね肉、ごはん…" autoComplete="off" />
    </label>
    <p className="picker-status" aria-live="polite">{visibleStatus === "loading" ? "検索中…" : visibleStatus === "error" ? "更新できませんでした" : query ? `${visibleFoods.length}件の候補` : "お気に入り・最近使った食品・おすすめ"}</p>
    <div className="food-options" role="listbox" aria-label="食品候補">
      {visibleFoods.map((food, index) => <div className="food-option-wrap" key={food.id}>
        {(index === 0 || visibleFoods[index - 1].suggestionGroup !== food.suggestionGroup) && <p className="suggestion-heading">{groupLabels[food.suggestionGroup]}</p>}
        <FoodSwipeRow id={food.id} name={food.displayName} state="visible" own={food.sourceType === "USER"}
          enabled={food.sourceType === "USER" || food.sourceType === "MEXT"}>
        <div className="food-option-row">
          <button type="button" role="option" aria-selected={selected?.id === food.id} className="food-option" onClick={() => {
            setSelected(food);
            chooseAmount(defaultAvailableUnit(food) === "g" ? 100 : 1, defaultAvailableUnit(food));
          }}>
            <span><strong>{food.displayName}</strong>{food.foodState && <small>{food.foodState}</small>}</span>
            <span>{nutrition(food)}</span>
            {food.officialName && food.officialName !== food.displayName && <small className="official-name">公式: {food.officialName}</small>}
          </button>
          <button type="button" className={`favorite-button${food.isFavorite ? " active" : ""}`} disabled={pendingFavoriteIds.has(food.id)} aria-label={`${food.displayName}を${pendingFavoriteIds.has(food.id) ? "更新中" : food.isFavorite ? "お気に入りから解除" : "お気に入りに追加"}`} aria-pressed={food.isFavorite} onClick={() => toggleFavorite(food)}>{pendingFavoriteIds.has(food.id) ? "…" : "★"}</button>
        </div>
        </FoodSwipeRow>
      </div>)}
      {!visibleFoods.length && visibleStatus !== "loading" && <p className="empty">一致する食品がありません</p>}
    </div>
    {selected && <div className="inline-fields food-amount-fields">
      <label>量<input id={quantityInputId} name="quantity" type="number" min="0.01" max="100000" step="0.01" defaultValue={defaultAvailableUnit(selected) === "g" ? 100 : 1} required /></label>
      <label>単位{availableUnits(selected).length > 1
        ? <select id={unitInputId} name="unit" defaultValue={defaultAvailableUnit(selected)} key={selected.id} required>{availableUnits(selected).map((unit) => <option key={unit} value={unit}>{unit}</option>)}</select>
        : <><span className="fixed-unit">{availableUnits(selected)[0]}</span><input id={unitInputId} type="hidden" name="unit" value={availableUnits(selected)[0]} /></>}</label>
    </div>}
    {selected && availableUnits(selected).length === 1 && availableUnits(selected)[0] === "g" && <p className="unit-hint">この食品はg入力に対応しています。個・本などを使う場合は、食品辞書で自分用の換算値を登録できます。</p>}
    {selected?.frequentAmounts.length ? <div className="amount-suggestions"><span>よく使う量</span>{selected.frequentAmounts.filter((amount) => availableUnits(selected).includes(amount.unit)).map((amount) => <button type="button" className="amount-chip" key={`${amount.quantity}-${amount.unit}`} onClick={() => chooseAmount(amount.quantity, amount.unit)}>{amount.quantity}{amount.unit}</button>)}</div> : null}
  </fieldset>;
}
