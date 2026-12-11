// Runs the demo seed against PGlite to prove the seed SQL is valid and consistent.
import { PGlite } from "@electric-sql/pglite";
import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DEMO_ACCOUNTS, insertDemoData } from "../../scripts/demo-data.mts";

it("seeds demo data that satisfies every constraint", async () => {
  const root = join(import.meta.dirname, "..", "..");
  const db = new PGlite();
  await db.exec(readFileSync(join(root, "tests/db/supabase-stub.sql"), "utf8"));
  for (const f of readdirSync(join(root, "supabase/migrations")).sort()) await db.exec(readFileSync(join(root, "supabase/migrations", f), "utf8"));
  const userIds: Record<string, string> = {};
  let n = 1;
  for (const role of Object.keys(DEMO_ACCOUNTS)) {
    userIds[role] = `00000000-0000-0000-0000-00000000000${n++}`;
    await db.query("insert into auth.users values ($1, $2)", [userIds[role], role]);
  }
  await db.exec("set timezone = 'Asia/Singapore'");
  await insertDemoData((sql, params) => db.query(sql, params), userIds);
  const counts = (await db.query<{ e: number; c: number; a: number; r: number }>(
    `select (select count(*)::int from public.employees) e, (select count(*)::int from public.courses) c,
            (select count(*)::int from public.applications) a, (select count(*)::int from public.training_records) r`)).rows[0];
  assert.ok(counts.e >= 40 && counts.c === 14 && counts.a > 60 && counts.r > 60, JSON.stringify(counts));
  const over = await db.query("select code from public.courses where seats_taken > max_participants");
  assert.equal(over.rows.length, 0);
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ role: "service_role" })]);
  const rem = await db.query<{ r: { created: number } }>("select public.run_reminders() r");
  assert.ok(rem.rows[0].r.created > 0);
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: userIds.hr, role: "authenticated" })]);
  await db.exec("set role authenticated");
  const stats = await db.query<{ s: Record<string, number> }>("select public.dashboard_stats(private.today() - 365, private.today(), null) s");
  console.log(JSON.stringify(stats.rows[0].s).slice(0, 600));
});
