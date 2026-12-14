"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { assertSameOrigin } from "@/lib/security";
import { saveBeastSettings } from "@/lib/repositories/beast";

export async function updateBeastSettings(formData:FormData){await assertSameOrigin();const user=await requireUser();const enabled=formData.get("mode")==="beast";const proteinTarget=Number(formData.get("proteinTarget")),fatTarget=Number(formData.get("fatTarget")),carbsTarget=Number(formData.get("carbsTarget"));if(![proteinTarget,fatTarget,carbsTarget].every(v=>Number.isFinite(v)&&v>0&&v<=1000))redirect("/settings?error=beast_targets");await saveBeastSettings(user.id,{enabled,proteinTarget,fatTarget,carbsTarget});revalidatePath("/","layout");revalidatePath("/settings");revalidatePath("/beast");revalidatePath("/calendar");redirect("/settings?notice=mode_saved")}
