type BeastPfcInput = {
  protein: number;
  proteinTarget: number;
  fat: number;
  fatTarget: number;
  carbs: number;
  carbsTarget: number;
};

function reached(current: number, target: number) {
  return Number.isFinite(current) && current >= 0 && Number.isFinite(target) && target > 0 && current >= target;
}

export function beastPfcStatus(input: BeastPfcInput) {
  const protein = reached(input.protein, input.proteinTarget);
  const fat = reached(input.fat, input.fatTarget);
  const carbs = reached(input.carbs, input.carbsTarget);
  const label = `今日のPFC達成状況：Protein${protein ? "達成" : "未達成"}、Fat${fat ? "達成" : "未達成"}、Carbs${carbs ? "達成" : "未達成"}`;
  return { protein, fat, carbs, label };
}

export function beastPfcMask(status: Pick<ReturnType<typeof beastPfcStatus>, "protein" | "fat" | "carbs">) {
  return `${status.protein ? 1 : 0}${status.fat ? 1 : 0}${status.carbs ? 1 : 0}`;
}

export function shouldCelebratePfcTransition(previous: string | null, current: string) {
  return previous !== null && previous !== "111" && current === "111";
}
