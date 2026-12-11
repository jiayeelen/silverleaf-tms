import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Employee } from "@/lib/types";

export interface Viewer {
  userId: string;
  email: string;
  employee: Employee & { department: { id: string; name: string; code: string } | null };
  isHR: boolean;
  isRO: boolean;
  isHOD: boolean;
  hodDepartments: { id: string; name: string }[];
  isApprover: boolean;
}

/** The signed-in user and their roles, once per request. Null when signed out or not linked to an employee. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  // Everything after sign-in is per-request (and pages read today's date), so keep it out of prerendering.
  await io();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data: employee } = await supabase
    .from("employees")
    .select("*, department:departments!employees_department_id_fkey(id, name, code)")
    .eq("user_id", auth.user.id)
    .eq("is_active", true)
    .maybeSingle();
  if (!employee) return null;
  const [reports, hod] = await Promise.all([
    supabase.from("employees").select("id", { count: "exact", head: true }).eq("reporting_officer_id", employee.id).eq("is_active", true),
    supabase.from("departments").select("id, name").eq("hod_id", employee.id).order("name"),
  ]);
  const hodDepartments = hod.data ?? [];
  const isRO = (reports.count ?? 0) > 0;
  return {
    userId: auth.user.id,
    email: auth.user.email ?? employee.email,
    employee,
    isHR: employee.is_hr_admin,
    isRO,
    isHOD: hodDepartments.length > 0,
    hodDepartments,
    isApprover: isRO || hodDepartments.length > 0 || employee.is_hr_admin,
  };
});

type Need = "hr" | "approver" | "ro" | "hod" | "hod_or_hr";

/** For pages: redirects to login when signed out and to /forbidden when the role is missing. */
export async function requireViewer(need?: Need): Promise<Viewer> {
  await io();
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  const viewer = await getViewer();
  if (!viewer) redirect("/no-access");
  if (viewer.employee.must_change_password) redirect("/change-password");
  if (need && !hasRole(viewer, need)) redirect("/forbidden");
  return viewer;
}

export function hasRole(v: Viewer, need: Need) {
  switch (need) {
    case "hr": return v.isHR;
    case "approver": return v.isApprover;
    case "ro": return v.isRO;
    case "hod": return v.isHOD;
    case "hod_or_hr": return v.isHOD || v.isHR;
  }
}

/** For server actions and route handlers: returns null instead of redirecting. */
export async function viewerFor(need?: Need) {
  const viewer = await getViewer();
  if (!viewer) return null;
  if (need && !hasRole(viewer, need)) return null;
  return viewer;
}
