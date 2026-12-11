export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);

export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

export const DEMO_ACCOUNTS = [
  { key: "employee", label: "Employee", email: "demo.employee@example.com", who: "Aisha Rahman, Staff Nurse" },
  { key: "ro", label: "Reporting officer", email: "demo.ro@example.com", who: "Daniel Koh, Nurse Manager" },
  { key: "hod", label: "Head of department", email: "demo.hod@example.com", who: "Margaret Lim, Director of Nursing" },
  { key: "hr", label: "HR administrator", email: "demo.hr@example.com", who: "Priya Nair, HR Manager" },
] as const;

export function isDemoMode() {
  return process.env.DEMO_MODE === "true" && Boolean(process.env.DEMO_PASSWORD);
}

export function emailConfig() {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  return {
    configured: Boolean(apiKey && from),
    apiKey,
    from,
    testRecipient: process.env.EMAIL_TEST_RECIPIENT || null,
  };
}

/** Server only: the service role key is needed to create sign-ins and reset passwords. */
export function isSupabaseAdminConfigured() {
  return Boolean(isSupabaseConfigured && process.env.SUPABASE_SERVICE_ROLE_KEY);
}
