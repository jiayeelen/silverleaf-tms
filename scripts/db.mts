// Database setup for a Supabase project.
//   npm run db:migrate   apply supabase/migrations/*.sql that have not run yet
//   npm run db:seed      load fictional demo data and demo sign-ins (refuses if data exists)
//   npm run db:reseed    wipe all app data and demo sign-ins, then seed again
// Reads SUPABASE_DB_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and DEMO_PASSWORD
// from .env.local. Never prints secrets.
import { config } from "dotenv";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DEMO_ACCOUNTS, insertDemoData } from "./demo-data.mts";

const root = join(import.meta.dirname, "..");
const envFile = join(root, ".env.local");
config({ path: envFile, quiet: true });

const cmd = process.argv[2];
const need = (k: string) => {
  const v = process.env[k];
  if (!v) {
    console.error(`Missing ${k} in .env.local. See .env.example.`);
    process.exit(1);
  }
  return v;
};

const client = new pg.Client({ connectionString: need("SUPABASE_DB_URL"), ssl: { rejectUnauthorized: false } });
await client.connect();
// Seed dates are relative to today in Singapore
await client.query("set timezone = 'Asia/Singapore'");

async function migrate() {
  await client.query(`create schema if not exists private;
    create table if not exists private.schema_migrations (name text primary key, applied_at timestamptz not null default now())`);
  const done = new Set((await client.query("select name from private.schema_migrations")).rows.map((r) => r.name));
  const dir = join(root, "supabase/migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(f)) continue;
    process.stdout.write(`Applying ${f} ... `);
    await client.query("begin");
    try {
      await client.query(readFileSync(join(dir, f), "utf8"));
      await client.query("insert into private.schema_migrations (name) values ($1)", [f]);
      await client.query("commit");
      console.log("done");
    } catch (e) {
      await client.query("rollback");
      console.log("failed");
      throw e;
    }
  }
  console.log("Migrations up to date.");
}

async function seedData() {
  const existing = await client.query("select count(*)::int n from public.employees");
  if (existing.rows[0].n > 0) {
    console.error("The database already has employees. Use `npm run db:reseed` to wipe and reseed demo data.");
    process.exit(1);
  }
  const url = need("NEXT_PUBLIC_SUPABASE_URL");
  const serviceKey = need("SUPABASE_SERVICE_ROLE_KEY");
  let password = process.env.DEMO_PASSWORD;
  if (!password) {
    password = randomBytes(18).toString("base64url");
    appendFileSync(envFile, `${existsSync(envFile) ? "\n" : ""}DEMO_PASSWORD=${password}\n`);
    console.log("Generated DEMO_PASSWORD and saved it to .env.local.");
  }
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const userIds: Record<string, string> = {};
  for (const [role, email] of Object.entries(DEMO_ACCOUNTS)) {
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw new Error(`Could not create demo sign-in for ${role}: ${error.message}`);
    userIds[role] = data.user.id;
  }

  const q = (sql: string, params: unknown[] = []) => client.query(sql, params);

  await q("begin");
  try {
    await insertDemoData(q, userIds);
    await q("commit");
  } catch (e) {
    await q("rollback");
    for (const uid of Object.values(userIds)) await admin.auth.admin.deleteUser(uid);
    throw e;
  }

  // Generate the first round of reminders so the notification centre is populated
  await client.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ role: "service_role" })]);
  const r = await client.query("select public.run_reminders() as r");
  console.log(`Seeded demo data. Reminders created: ${r.rows[0].r.created}.`);
  console.log("Demo sign-ins:", Object.values(DEMO_ACCOUNTS).join(", "), "(password is DEMO_PASSWORD in .env.local)");
}

async function wipe() {
  const url = need("NEXT_PUBLIC_SUPABASE_URL");
  const admin = createClient(url, need("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const users = (await client.query("select user_id from public.employees where user_id is not null")).rows.map((r) => r.user_id as string);
  await client.query(`truncate public.notifications, public.application_events, public.expenditures, public.training_records,
    public.applications, public.budgets, public.courses, public.mandatory_requirements, public.audit_logs restart identity cascade`);
  await client.query("update public.departments set hod_id = null");
  await client.query("truncate public.employees, public.departments, public.job_roles, public.training_categories cascade");
  for (const uid of users) await admin.auth.admin.deleteUser(uid);
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data?.users ?? []) if (Object.values(DEMO_ACCOUNTS).includes(u.email ?? "")) await admin.auth.admin.deleteUser(u.id);
  await admin.storage.emptyBucket("certificates");
  console.log("Wiped app data and demo sign-ins.");
}

try {
  if (cmd === "migrate") await migrate();
  else if (cmd === "seed") await seedData();
  else if (cmd === "reseed") { await wipe(); await seedData(); }
  else console.log("Usage: tsx scripts/db.mts migrate|seed|reseed");
} finally {
  await client.end();
}
