export type NutrientKey = "calories" | "proteinG" | "fatG" | "carbsG";
export type NutrientMarker = "numeric" | "estimated" | "trace" | "estimated_trace" | "unmeasured" | "missing";

export type ParsedNutrient = {
  value: number | null;
  raw: string;
  marker: NutrientMarker;
};

export type NormalizedMextFood = {
  sourceCode: string;
  sourceVersion: string;
  officialName: string;
  displayName: string;
  normalizedDisplayName: string;
  normalizedOfficialName: string;
  category: string;
  foodState: string | null;
  calories: number | null;
  proteinG: number | null;
  fatG: number | null;
  carbsG: number | null;
  isFeatured: boolean;
  searchPriority: number;
  nutritionMetadata: Record<NutrientKey, ParsedNutrient> & { corrections: string[] };
  aliases: string[];
};

export type ImportQualityReport = {
  sourceVersion: string;
  sourceRows: number;
  normalizedRows: number;
  skippedRows: number;
  duplicateSourceCodes: string[];
  validationErrors: string[];
  rowsWithSpecialValues: number;
  rowsWithNullNutrition: number;
  nullCounts: Record<NutrientKey, number>;
  markerCounts: Record<NutrientMarker, number>;
  correctionApplications: number;
  featuredMapped: Array<{ sourceCode: string; displayName: string; officialName: string }>;
  missingFeaturedCodes: string[];
  aliasCount: number;
};
