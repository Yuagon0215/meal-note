export type FoodSnapshotV1 = {
  schemaVersion: 1;
  foodName: string;
  sourceType: string;
  sourceCode: string | null;
  sourceVersion: string | null;
  basisQuantity: number;
  basisUnit: string;
  defaultUnit: string;
  gramsPerUnit: number | null;
  calories: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
};

export type FoodSnapshot = FoodSnapshotV1;
