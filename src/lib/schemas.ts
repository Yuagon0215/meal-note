import { z } from "zod";
import { MEAL_TYPES } from "@/types/domain";
import { USERNAME_PATTERN } from "@/lib/username";
import { FOOD_UNITS } from "@/lib/food-units";

const finiteNonNegative = z.coerce.number().finite().min(0).max(1_000_000);
export const authSchema = z.object({
  username: z.string().trim().min(2).max(32).regex(USERNAME_PATTERN),
  password: z.string().min(5).max(128),
});
export const signupSchema = authSchema.extend({
  password: z.string().min(15).max(128),
  displayName: z.string().trim().max(80).optional(),
  recoveryEmail: z.union([z.literal(""), z.email().max(254)]).optional(),
});
export const foodSchema = z.object({
  creationRequestId: z.uuid(),
  displayName: z.string().trim().min(1, "食品名を入力してください").max(120),
  basisQuantity: z.coerce.number().finite().positive().max(100_000),
  basisUnit: z.enum(FOOD_UNITS),
  defaultUnit: z.enum(FOOD_UNITS),
  gramsPerUnit: z.union([z.literal(""), z.coerce.number().finite().positive().max(100_000)]).optional(),
  calories: finiteNonNegative,
  proteinG: finiteNonNegative,
  fatG: finiteNonNegative,
  carbsG: finiteNonNegative,
}).superRefine((food, context) => {
  if (food.basisUnit === "g" && food.defaultUnit !== "g" && !food.gramsPerUnit) {
    context.addIssue({ code:"custom", path:["gramsPerUnit"], message:"g以外の入力単位には換算値が必要です" });
  }
  if (food.basisUnit !== "g" && food.defaultUnit !== food.basisUnit) {
    context.addIssue({ code:"custom", path:["defaultUnit"], message:"g以外の基準では入力単位を基準単位に合わせてください" });
  }
  if (food.gramsPerUnit && (food.basisUnit !== "g" || food.defaultUnit === "g")) {
    context.addIssue({ code:"custom", path:["gramsPerUnit"], message:"g換算値はg基準の食品を別の単位で入力する場合だけ指定してください" });
  }
});
export const mealItemSchema = z.object({
  creationRequestId: z.uuid(),
  eatenOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mealType: z.enum(MEAL_TYPES),
  foodId: z.uuid(),
  quantity: z.coerce.number().finite().positive().max(100_000),
  unit: z.enum(FOOD_UNITS),
});
export const inlineFoodMealSchema = foodSchema.and(z.object({
  eatenOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mealType: z.enum(MEAL_TYPES),
  mealQuantity: z.coerce.number().finite().positive().max(100_000),
  mealUnit: z.enum(FOOD_UNITS),
}));
export const yesterdayCopySchema = z.object({
  creationRequestId: z.uuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mealType: z.enum(MEAL_TYPES),
});
export const templateApplicationSchema = yesterdayCopySchema.extend({
  templateId: z.uuid(),
});
