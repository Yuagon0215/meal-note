import type { Food } from "@/types/domain";
import { randomUUID } from "node:crypto";
import { SubmitButton } from "@/components/submit-button";
import { FoodFormFields } from "@/components/food-form-fields";

export function FoodForm({ action, food, submitLabel }: { action: (data: FormData) => void | Promise<void>; food?: Food; submitLabel: string }) {
  return <form action={action} className="stack food-form">{food && <input type="hidden" name="id" value={food.id} />}
    <input type="hidden" name="creationRequestId" value={randomUUID()} />
    <FoodFormFields food={food} />
    <SubmitButton className="primary" pendingLabel="保存中…">{submitLabel}</SubmitButton>
  </form>;
}
