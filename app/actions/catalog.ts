"use server";

import { revalidatePath } from "next/cache";
import {
  setCatalogItemAvailabilityForAdmin,
  upsertCatalogCategoryForAdmin,
  upsertCatalogItemForAdmin,
  type AdminCatalogCategoryInput,
  type AdminCatalogItemInput,
  type AdminSetItemAvailabilityInput,
} from "@/lib/catalog/admin";

function revalidateCatalogPaths() {
  revalidatePath("/menu");
  revalidatePath("/merch");
  revalidatePath("/admin");
}

export async function upsertCatalogCategoryAction(
  input: AdminCatalogCategoryInput,
) {
  const result = await upsertCatalogCategoryForAdmin(input);
  if (result.ok) {
    revalidateCatalogPaths();
  }
  return result;
}

export async function upsertCatalogItemAction(input: AdminCatalogItemInput) {
  const result = await upsertCatalogItemForAdmin(input);
  if (result.ok) {
    revalidateCatalogPaths();
  }
  return result;
}

export async function setCatalogItemAvailabilityAction(
  input: AdminSetItemAvailabilityInput,
) {
  const result = await setCatalogItemAvailabilityForAdmin(input);
  if (result.ok) {
    revalidateCatalogPaths();
  }
  return result;
}
