import "server-only";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { deliverPendingEmails } from "@/lib/email";

/** Call after any change: refreshes cached pages and sends any emails the change queued. */
export function afterMutation() {
  revalidatePath("/", "layout");
  after(async () => {
    try {
      await deliverPendingEmails();
    } catch (e) {
      console.error("Email delivery failed", e);
    }
  });
}

export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
