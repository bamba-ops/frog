"use server";

import { revalidatePath } from "next/cache";
import {
  releaseRewardHoldForMember,
  reserveRewardHoldForMember,
} from "@/lib/loyalty/server";
import type {
  ReleaseRewardHoldInput,
  ReserveRewardHoldInput,
} from "@/lib/loyalty/schemas";

export async function reserveRewardHoldAction(input: ReserveRewardHoldInput) {
  const result = await reserveRewardHoldForMember(input);
  if (result.ok) {
    revalidatePath("/club");
    revalidatePath("/club/wallet");
    revalidatePath("/club/card");
  }
  return result;
}

export async function releaseRewardHoldAction(input: ReleaseRewardHoldInput) {
  const result = await releaseRewardHoldForMember(input);
  if (result.ok) {
    revalidatePath("/club");
    revalidatePath("/club/wallet");
    revalidatePath("/club/card");
  }
  return result;
}
