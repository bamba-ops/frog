"use server";

import { revalidatePath } from "next/cache";
import {
  cancelEventReservationForMember,
  checkInEventTicketForStaff,
  reserveEventSpotForMember,
} from "@/lib/events/server";
import type {
  CancelEventReservationInput,
  CheckInEventTicketInput,
  ReserveEventSpotInput,
} from "@/lib/events/schemas";

export async function reserveEventSpotAction(input: ReserveEventSpotInput) {
  const result = await reserveEventSpotForMember(input);
  if (result.ok) {
    revalidatePath("/events");
    revalidatePath("/club/bookings");
  }
  return result;
}

export async function cancelEventReservationAction(
  input: CancelEventReservationInput,
) {
  const result = await cancelEventReservationForMember(input);
  if (result.ok) {
    revalidatePath("/events");
    revalidatePath("/club/bookings");
  }
  return result;
}

export async function checkInEventTicketAction(input: CheckInEventTicketInput) {
  const result = await checkInEventTicketForStaff(input);
  if (result.ok) {
    revalidatePath("/staff/check-in");
    revalidatePath("/events");
    revalidatePath("/club/bookings");
  }
  return result;
}
