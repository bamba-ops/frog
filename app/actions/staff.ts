"use server";

import { revalidatePath } from "next/cache";
import {
  lookupMemberForStaffServer,
  reconcileManualSaleForManagerServer,
  recordCounterSaleForStaffServer,
} from "@/lib/staff/server";
import type {
  CounterSaleInput,
  ReconcileManualSaleInput,
  StaffLookupInput,
} from "@/lib/staff/schemas";

export async function lookupMemberForStaffAction(input: StaffLookupInput) {
  return lookupMemberForStaffServer(input);
}

export async function recordCounterSaleAction(input: CounterSaleInput) {
  const result = await recordCounterSaleForStaffServer(input);
  if (result.ok) {
    revalidatePath("/staff/scan");
    revalidatePath("/club");
    revalidatePath("/club/wallet");
  }
  return result;
}

export async function reconcileManualSaleAction(
  input: ReconcileManualSaleInput,
) {
  const result = await reconcileManualSaleForManagerServer(input);
  if (result.ok) {
    revalidatePath("/staff/scan");
  }
  return result;
}
