"use server";

import { revalidatePath } from "next/cache";
import type { AdjustVariantStockInput } from "@/lib/merch/schemas";
import { adjustVariantStockForManager } from "@/lib/merch/server";

export async function adjustVariantStockAction(input: AdjustVariantStockInput) {
  const result = await adjustVariantStockForManager(input);
  if (result.ok) {
    revalidatePath("/merch");
    revalidatePath("/admin");
  }
  return result;
}
