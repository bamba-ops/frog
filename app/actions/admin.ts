"use server";

import { revalidatePath } from "next/cache";
import {
  exportMemberCndpDataForAdmin,
  setStaffRoleForAdmin,
} from "@/lib/admin/server";
import type {
  AdminExportCndpInput,
  AdminSetStaffRoleInput,
} from "@/lib/admin/schemas";
import type { ProcessSaleRefundInput } from "@/lib/loyalty/schemas";
import { processSaleRefundForManager } from "@/lib/loyalty/server";

export async function setStaffRoleAction(input: AdminSetStaffRoleInput) {
  const result = await setStaffRoleForAdmin(input);
  if (result.ok) {
    revalidatePath("/admin");
    revalidatePath("/admin/settings");
    revalidatePath("/admin/audit");
  }
  return result;
}

export async function exportMemberCndpAction(input: AdminExportCndpInput) {
  const result = await exportMemberCndpDataForAdmin(input);
  if (result.ok) {
    revalidatePath("/admin/audit");
  }
  return result;
}

export async function processAdminRefundAction(input: ProcessSaleRefundInput) {
  const result = await processSaleRefundForManager(input);
  if (result.ok) {
    revalidatePath("/admin");
    revalidatePath("/admin/audit");
    revalidatePath("/admin/members");
  }
  return result;
}
