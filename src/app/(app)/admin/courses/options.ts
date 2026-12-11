import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Lookup lists used by the course form. */
export async function courseFormOptions() {
  const supabase = await createClient();
  const [cats, depts, roles, reqs] = await Promise.all([
    supabase.from("training_categories").select("id, name").order("name"),
    supabase.from("departments").select("id, name").order("name"),
    supabase.from("job_roles").select("id, name").order("name"),
    supabase.from("mandatory_requirements").select("id, name").eq("is_active", true).order("name"),
  ]);
  return { categories: cats.data ?? [], departments: depts.data ?? [], jobRoles: roles.data ?? [], requirements: reqs.data ?? [] };
}
