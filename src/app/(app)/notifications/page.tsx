import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { emailConfig } from "@/lib/env";
import { PageHeader } from "@/components/page-header";
import type { Notification } from "@/lib/types";
import { NotificationList } from "./list";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const viewer = await requireViewer();
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("recipient_id", viewer.employee.id)
    .order("created_at", { ascending: false })
    .limit(300);
  const email = emailConfig();
  return (
    <>
      <PageHeader
        title="Notifications"
        description={
          <>
            Every notification appears here in the app. Each one also shows what happened to its email:{" "}
            {email.configured ? "email delivery is set up, so you see whether it was sent or failed." : "email delivery is not set up, so no emails are sent."}
          </>
        }
      />
      <NotificationList items={(data ?? []) as Notification[]} />
    </>
  );
}
