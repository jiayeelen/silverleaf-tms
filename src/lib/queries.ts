import "server-only";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export interface Person {
  id: string;
  full_name: string;
  designation: string;
  department_id: string;
  is_active: boolean;
}

/** Colleague names (no contact details), visible to every employee. */
export async function getDirectory(supabase: Client) {
  const { data } = await supabase.rpc("directory");
  const map = new Map<string, Person>();
  for (const p of (data ?? []) as Person[]) map.set(p.id, p);
  return map;
}

export const APPLICATION_SELECT =
  "*, course:courses(id, code, title, start_date, end_date, start_time, end_time, venue, fee, training_hours, delivery, status, provider, max_participants, seats_taken)";

export interface AppCourse {
  id: string;
  code: string;
  title: string;
  start_date: string;
  end_date: string;
  start_time: string;
  end_time: string;
  venue: string;
  fee: number;
  training_hours: number;
  delivery: "internal" | "external";
  status: "draft" | "published" | "cancelled";
  provider: string;
  max_participants: number;
  seats_taken: number;
}
