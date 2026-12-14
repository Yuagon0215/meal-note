"use client";

import { useEffect, useState, type FocusEvent } from "react";
import type { Food } from "@/types/domain";
import { FOOD_UNITS, isFoodUnit, type FoodUnit } from "@/lib/food-units";
import { numericValueAfterBlur, numericValueAfterFocus } from "@/lib/numeric-input";
import { basisQuantityAfterUnitChange } from "@/lib/food-form-input";

function foodUnit(value: string | undefined, fallback: FoodUnit): FoodUnit {
  return value && isFoodUnit(value) ? value : fallback;
}

function NutritionInput({ label, name, initialValue }: { label: string; name: string; initialValue: number | null | undefined }) {
  const [value, setValue] = useState(String(initialValue ?? 0));
  function handleFocus(event: FocusEvent<HTMLInputElement>) {
    setValue(numericValueAfterFocus(event.currentTarget.value));
  }
  return <label>{label}<input name={name} type="number" required min="0" step="0.01" inputMode="decimal"
    value={value} onChange={(event) => setValue(event.currentTarget.value)} onFocus={handleFocus}
    onBlur={(event) => setValue(numericValueAfterBlur(event.currentTarget.value))} /></label>;
}

export function FoodFormFields({ food, mealAmount = false }: { food?: Food; mealAmount?: boolean }) {
  const [ready, setReady] = useState(false);
  const initialBasisUnit = foodUnit(food?.basisUnit, "g");
  const [basisUnit, setBasisUnit] = useState<FoodUnit>(initialBasisUnit);
  const [basisQuantity, setBasisQuantity] = useState(String(food?.basisQuantity ?? 100));
  const [basisQuantityDirty, setBasisQuantityDirty] = useState(false);
  const [defaultUnit, setDefaultUnit] = useState<FoodUnit>(foodUnit(food?.defaultUnit, initialBasisUnit));
  const [gramsPerUnit, setGramsPerUnit] = useState(food?.gramsPerUnit ? String(food.gramsPerUnit) : "");
  const [mealQuantity, setMealQuantity] = useState(String(food?.basisQuantity ?? 100));
  const [mealQuantityDirty, setMealQuantityDirty] = useState(false);
  const needsGramConversion = basisUnit === "g" && defaultUnit !== "g";
  const defaultUnits = basisUnit === "g" ? FOOD_UNITS : [basisUnit];

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setReady(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  function changeBasisUnit(next: FoodUnit) {
    const nextBasisQuantity = basisQuantityAfterUnitChange(basisQuantity, next, {
      dirty: basisQuantityDirty,
      isNew: !food,
    });
    setBasisQuantity(nextBasisQuantity);
    if (mealAmount && !mealQuantityDirty) setMealQuantity(nextBasisQuantity);
    setBasisUnit(next);
    setDefaultUnit(next);
    setGramsPerUnit("");
  }

  function changeDefaultUnit(next: FoodUnit) {
    setDefaultUnit(next);
    if (mealAmount && !mealQuantityDirty) setMealQuantity(next === basisUnit ? basisQuantity : "1");
    if (next === "g") setGramsPerUnit("");
  }

  return <>
    <label>食品名<input name="displayName" required maxLength={120} defaultValue={food?.displayName} data-food-form-ready={ready ? "true" : "false"} /></label>
    <div className="inline-fields">
      <label>基準量<input name="basisQuantity" type="number" required min="0.01" step="0.01" inputMode="decimal" value={basisQuantity}
        onChange={(event) => { const value=event.currentTarget.value; setBasisQuantity(value); setBasisQuantityDirty(true); if(mealAmount&&!mealQuantityDirty)setMealQuantity(value); }} /></label>
      <label>基準単位<select name="basisUnit" required value={basisUnit} onChange={(event) => changeBasisUnit(event.currentTarget.value as FoodUnit)}>{FOOD_UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}</select></label>
    </div>
    <div className="inline-fields">
      <label>普段使う入力単位<select name="defaultUnit" required value={defaultUnit} onChange={(event) => changeDefaultUnit(event.currentTarget.value as FoodUnit)}>{defaultUnits.map((unit) => <option key={unit} value={unit}>{unit}</option>)}</select></label>
      <label>1入力単位あたりのg数 <span className="optional">{needsGramConversion ? "必須" : "換算時のみ"}</span>
        <input name="gramsPerUnit" type="number" required={needsGramConversion} disabled={!needsGramConversion} min="0.01" step="0.01" inputMode="decimal"
          placeholder="例: 1個 = 50gなら50" value={gramsPerUnit} onChange={(event) => setGramsPerUnit(event.currentTarget.value)} />
      </label>
    </div>
    <p className="form-hint">100g基準の食品で「個・本・杯・パック・枚・食」を使う場合だけ、自分用の換算値を登録してください。個・本などを基準単位にする場合、g換算は不要です。</p>
    <div className="nutrition-fields">
      <NutritionInput label="Calories" name="calories" initialValue={food?.calories} />
      <NutritionInput label="Protein" name="proteinG" initialValue={food?.proteinG} />
      <NutritionInput label="Fat" name="fatG" initialValue={food?.fatG} />
      <NutritionInput label="Carbs" name="carbsG" initialValue={food?.carbsG} />
    </div>
    {mealAmount && <div className="inline-fields meal-amount-fields">
      <label>今回食べた量<input name="mealQuantity" type="number" required min="0.01" max="100000" step="0.01" inputMode="decimal"
        value={mealQuantity} onChange={(event)=>{setMealQuantity(event.currentTarget.value);setMealQuantityDirty(true);}} /></label>
      <label>今回の単位<select className="fixed-unit-select" name="mealUnit" value={defaultUnit} onChange={()=>undefined} aria-readonly="true">
        <option value={defaultUnit}>{defaultUnit}</option></select></label>
    </div>}
  </>;
}
