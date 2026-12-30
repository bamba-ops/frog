"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import {
  createStaffUserForAdmin,
  exportMemberCndpDataForAdmin,
  getAdminMemberAuditLedger,
  setStaffRoleForAdmin,
  upsertEventForAdmin,
  type AdminActionResult,
} from "@/lib/admin/server";
import type {
  AdminCreateStaffUserInput,
  AdminExportCndpInput,
  AdminMemberLedgerInput,
  AdminSetStaffRoleInput,
  AdminUpsertEventInput,
} from "@/lib/admin/schemas";
import { requireStaffRole } from "@/lib/auth/session";
import type { ProcessSaleRefundInput } from "@/lib/loyalty/schemas";
import { processSaleRefundForManager } from "@/lib/loyalty/server";
import { createClient } from "@/lib/supabase/server";

const MAX_EVENT_IMAGE_BYTES = 2 * 1024 * 1024;
const EVENT_IMAGES_BUCKET = "event-images";

function detectAllowedImageExtension(
  mimeType: string,
  buffer: Buffer,
): ".jpg" | ".png" | ".webp" | null {
  if (mimeType === "image/jpeg") {
    if (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    ) {
      return ".jpg";
    }
    return null;
  }

  if (mimeType === "image/png") {
    if (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    ) {
      return ".png";
    }
    return null;
  }

  if (mimeType === "image/webp") {
    if (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    ) {
      return ".webp";
    }
    return null;
  }

  return null;
}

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

export async function getAdminMemberLedgerAction(
  input: AdminMemberLedgerInput,
) {
  return getAdminMemberAuditLedger(input);
}

export async function upsertAdminEventAction(input: AdminUpsertEventInput) {
  const result = await upsertEventForAdmin(input);
  if (result.ok) {
    revalidatePath("/admin");
    revalidatePath("/admin/events");
    revalidatePath("/admin/audit");
    revalidatePath("/events");
    revalidatePath(`/events/${result.data.slug}`);
  }
  return result;
}

export async function uploadAdminEventImageAction(
  formData: FormData,
): Promise<AdminActionResult<{ imagePath: string }>> {
  const ctx = await requireStaffRole(["admin"]);
  const isAdmin = ctx.staffRoles.some(
    (sr) => sr.is_active && sr.role === "admin",
  );
  if (!isAdmin) {
    return {
      ok: false,
      error: {
        code: "unauthorized",
        message: "Admin role is required to upload event images.",
        sqlstate: "42501",
      },
    };
  }

  const rawFile = formData.get("file");
  if (!(rawFile instanceof File)) {
    return {
      ok: false,
      error: {
        code: "validation",
        message: "An image file is required.",
        sqlstate: "22023",
      },
    };
  }

  if (rawFile.size <= 0 || rawFile.size > MAX_EVENT_IMAGE_BYTES) {
    return {
      ok: false,
      error: {
        code: "validation",
        message: "Event image must be between 1 byte and 2 MB.",
        sqlstate: "22023",
      },
    };
  }

  const mimeType = rawFile.type.toLowerCase();
  if (
    mimeType !== "image/jpeg" &&
    mimeType !== "image/png" &&
    mimeType !== "image/webp"
  ) {
    return {
      ok: false,
      error: {
        code: "validation",
        message: "Only JPEG, PNG, and WebP images are supported.",
        sqlstate: "22023",
      },
    };
  }

  const buffer = Buffer.from(await rawFile.arrayBuffer());
  const extension = detectAllowedImageExtension(mimeType, buffer);
  if (!extension) {
    return {
      ok: false,
      error: {
        code: "validation",
        message: "Image file signature does not match an allowed format.",
        sqlstate: "22023",
      },
    };
  }

  const filename = `${randomUUID()}${extension}`;

  try {
    const supabase = await createClient();
    const { error: uploadError } = await supabase.storage
      .from(EVENT_IMAGES_BUCKET)
      .upload(filename, buffer, {
        contentType: mimeType,
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) {
      return {
        ok: false,
        error: {
          code: "unknown",
          message: "Unable to upload event image to storage.",
        },
      };
    }

    const { data: publicUrlData } = supabase.storage
      .from(EVENT_IMAGES_BUCKET)
      .getPublicUrl(filename);

    const publicUrl = publicUrlData?.publicUrl?.trim() ?? "";
    if (!publicUrl.startsWith("https://")) {
      return {
        ok: false,
        error: {
          code: "unknown",
          message: "Unable to resolve public URL for event image.",
        },
      };
    }

    return {
      ok: true,
      data: {
        imagePath: publicUrl,
      },
    };
  } catch {
    return {
      ok: false,
      error: {
        code: "unknown",
        message: "Unable to upload event image to storage.",
      },
    };
  }
}

export async function createStaffUserAction(input: AdminCreateStaffUserInput) {
  const result = await createStaffUserForAdmin(input);
  if (result.ok) {
    revalidatePath("/admin");
    revalidatePath("/admin/settings");
    revalidatePath("/admin/audit");
    revalidatePath("/admin/members");
  }
  return result;
}
