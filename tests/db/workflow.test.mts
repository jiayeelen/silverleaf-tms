// Database workflow and security tests. Runs every migration in PGlite (real Postgres in
// WebAssembly) with Supabase stand-ins, then exercises the rules as different users.
// Run: npm run test:db
import { PGlite } from "@electric-sql/pglite";
import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..", "..");
const db = new PGlite();

const U = {
  nurse1: "00000000-0000-0000-0000-000000000001",
  nurse2: "00000000-0000-0000-0000-000000000002",
  nurse3: "00000000-0000-0000-0000-000000000003",
  nurse4: "00000000-0000-0000-0000-000000000004",
  manager: "00000000-0000-0000-0000-000000000010",
  hod: "00000000-0000-0000-0000-000000000020",
  hr: "00000000-0000-0000-0000-000000000030",
  pharm: "00000000-0000-0000-0000-000000000040",
};
const E: Record<string, string> = {};
const C: Record<string, string> = {};
let NUR = "";
let PHA = "";

async function asSuper() {
  await db.exec("reset role; select set_config('request.jwt.claims', '', false);");
}
async function as(userId: string) {
  await db.exec("reset role;");
  await db.query("select set_config('request.jwt.claims', $1, false)", [
    JSON.stringify({ sub: userId, role: "authenticated" }),
  ]);
  await db.exec("set role authenticated;");
}
async function q<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return (await db.query<T>(sql, params)).rows;
}
async function one<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  const rows = await q<T>(sql, params);
  return rows[0];
}
async function rejects(p: Promise<unknown>, pattern: RegExp) {
  await assert.rejects(p, (err: Error) => {
    assert.match(err.message, pattern);
    return true;
  });
}
const apply = (course: string) => one<{ id: string; status: string }>("select * from public.apply_for_course($1)", [course]);
const decide = (app: string, d: string, comment?: string, just?: string) =>
  one<{ status: string }>("select * from public.decide_application($1, $2, $3, $4)", [app, d, comment ?? null, just ?? null]);

async function makeCourse(code: string, opts: Partial<Record<string, unknown>> = {}) {
  await asSuper();
  const o = {
    title: `Course ${code}`, start: "today + 30", end: "today + 30", st: "09:00", et: "17:00",
    max: 10, fee: 100, deadline: "today + 20", validity: null as number | null, requirement: null as string | null,
    status: "published", ...opts,
  };
  const row = await one<{ id: string }>(
    `insert into public.courses (code, title, category_id, delivery, provider, start_date, end_date, start_time, end_time,
       venue, max_participants, fee, training_hours, registration_deadline, certificate_validity_months, requirement_id,
       is_mandatory, status)
     select $1, $2, (select id from public.training_categories limit 1), 'external', 'Provider',
       private.today() + ${o.start.replace("today", "0")}, private.today() + ${o.end.replace("today", "0")},
       $3::time, $4::time, 'Room 1', $5, $6, 7.5, private.today() + ${o.deadline.replace("today", "0")}, $7::int, $8::uuid, $8::uuid is not null, $9::public.course_status
     returning id`,
    [code, o.title, o.st, o.et, o.max, o.fee, o.validity, o.requirement, o.status],
  );
  C[code] = row.id;
  return row.id;
}

before(async () => {
  await db.exec(readFileSync(join(root, "tests/db/supabase-stub.sql"), "utf8"));
  const dir = join(root, "supabase/migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    const sql = readFileSync(join(dir, f), "utf8");
    try {
      await db.exec(sql);
    } catch (e) {
      const err = e as Error & { position?: string; where?: string };
      const pos = Number(err.position ?? 0);
      const line = pos ? sql.slice(0, pos).split("\n").length : "?";
      throw new Error(`${f} line ${line}: ${err.message}${err.where ? ` (${err.where})` : ""}`);
    }
  }
  for (const [k, id] of Object.entries(U)) await db.query("insert into auth.users values ($1, $2)", [id, `${k}@example.org`]);
  NUR = (await one<{ id: string }>("insert into public.departments (code, name) values ('NUR', 'Nursing') returning id")).id;
  PHA = (await one<{ id: string }>("insert into public.departments (code, name) values ('PHA', 'Pharmacy') returning id")).id;
  const HRD = (await one<{ id: string }>("insert into public.departments (code, name) values ('HR', 'Human Resources') returning id")).id;
  await db.exec("insert into public.training_categories (name) values ('Clinical')");
  const emp = async (key: string, dept: string, ro: string | null, hr = false) => {
    E[key] = (await one<{ id: string }>(
      `insert into public.employees (user_id, employee_no, full_name, email, department_id, designation, reporting_officer_id, hire_date, is_hr_admin)
       values ($1, $2, $3, $4, $5, 'Staff', $6, '2020-01-01', $7) returning id`,
      [U[key as keyof typeof U], `E-${key.toUpperCase()}`, key, `${key}@example.org`, dept, ro, hr],
    )).id;
  };
  await emp("hod", NUR, null);
  await emp("manager", NUR, E.hod);
  for (const n of ["nurse1", "nurse2", "nurse3", "nurse4"]) await emp(n, NUR, E.manager);
  await emp("hr", HRD, null, true);
  await emp("pharm", PHA, null);
  await db.query("update public.departments set hod_id = $1 where id = $2", [E.hod, NUR]);
  await db.query("insert into public.budgets (department_id, fiscal_year, amount) select $1, y, 1000 from generate_series(2025, 2030) y", [NUR]);
});

describe("apply and approve", () => {
  it("holds a seat and routes to the RO", async () => {
    const course = await makeCourse("TRN-A1");
    await as(U.nurse1);
    const app = await apply(course);
    assert.equal(app.status, "pending_ro");
    await asSuper();
    const c = await one<{ seats_taken: number }>("select seats_taken from public.courses where id = $1", [course]);
    assert.equal(c.seats_taken, 1);
    const n = await one<{ count: number }>("select count(*)::int count from public.notifications where recipient_id = $1 and kind = 'approval_needed'", [E.manager]);
    assert.ok(n.count >= 1);
  });

  it("prevents duplicate applications", async () => {
    await as(U.nurse1);
    await rejects(apply(C["TRN-A1"]), /already have an active application/);
  });

  it("prevents overlapping schedules", async () => {
    const clash = await makeCourse("TRN-A2", { st: "13:00", et: "15:00" });
    await as(U.nurse1);
    await rejects(apply(clash), /clashes with "Course TRN-A1"/);
    const noClash = await makeCourse("TRN-A3", { st: "17:00", et: "18:00" });
    await as(U.nurse1);
    assert.equal((await apply(noClash)).status, "pending_ro");
  });

  it("only the right approver can decide, and RO rejection needs a reason and stops the flow", async () => {
    await as(U.nurse1);
    const app = await one<{ id: string }>("select id from public.applications where course_id = $1", [C["TRN-A3"]]);
    await as(U.hod);
    await rejects(decide(app.id, "approve"), /Only the reporting officer/);
    await as(U.nurse2);
    await rejects(decide(app.id, "approve"), /Application not found|Only the reporting officer/);
    await as(U.manager);
    await rejects(decide(app.id, "reject"), /Give a reason/);
    assert.equal((await decide(app.id, "reject", "Short-staffed that week")).status, "rejected");
    await as(U.hod);
    await rejects(decide(app.id, "approve"), /no longer waiting/);
    await asSuper();
    const c = await one<{ seats_taken: number }>("select seats_taken from public.courses where id = $1", [C["TRN-A3"]]);
    assert.equal(c.seats_taken, 0, "rejection releases the seat");
  });

  it("RO then HOD approval confirms the registration with full history", async () => {
    await as(U.nurse1);
    const app = await one<{ id: string }>("select id from public.applications where course_id = $1", [C["TRN-A1"]]);
    await as(U.manager);
    assert.equal((await decide(app.id, "approve", "Covered")).status, "pending_hod");
    await as(U.manager);
    await rejects(decide(app.id, "approve"), /Only the head of department/);
    await as(U.hod);
    assert.equal((await decide(app.id, "approve")).status, "approved");
    await as(U.nurse1);
    const events = await q<{ action: string }>("select action from public.application_events where application_id = $1 order by id", [app.id]);
    assert.deepEqual(events.map((e) => e.action), ["submitted", "approved_by_ro", "approved_by_hod"]);
  });

  it("HOD rejection never registers the employee", async () => {
    const course = await makeCourse("TRN-A4", { start: "today + 40", end: "today + 40", deadline: "today + 30" });
    await as(U.nurse2);
    const app = await apply(course);
    await as(U.manager);
    await decide(app.id, "approve");
    await as(U.hod);
    await rejects(decide(app.id, "reject", ""), /Give a reason/);
    assert.equal((await decide(app.id, "reject", "Budget frozen")).status, "rejected");
    await asSuper();
    const r = await one<{ holds_seat: boolean }>("select holds_seat from public.applications where id = $1", [app.id]);
    assert.equal(r.holds_seat, false);
  });

  it("the HOD's own reports skip straight to final approval (RO is the HOD)", async () => {
    const course = await makeCourse("TRN-A5", { start: "today + 50", end: "today + 50", deadline: "today + 40" });
    await as(U.manager);
    const app = await apply(course);
    assert.equal(app.status, "pending_ro");
    await as(U.hod);
    assert.equal((await decide(app.id, "approve")).status, "approved");
  });

  it("an HOD's own application goes to HR at the HOD stage", async () => {
    const course = await makeCourse("TRN-A6", { start: "today + 55", end: "today + 55", deadline: "today + 40" });
    await as(U.hod);
    const app = await apply(course);
    assert.equal(app.status, "pending_hod");
    await as(U.hod);
    await rejects(decide(app.id, "approve"), /own application/);
    await as(U.hr);
    assert.equal((await decide(app.id, "approve")).status, "approved");
  });

  it("rejects applications after the deadline and for draft courses", async () => {
    const late = await makeCourse("TRN-A7", { start: "today + 5", end: "today + 5", deadline: "today - 1" });
    const draft = await makeCourse("TRN-A8", { status: "draft" });
    await as(U.nurse3);
    await rejects(apply(late), /Registration closed/);
    await rejects(apply(draft), /not open/);
  });

  it("enforces target departments", async () => {
    const course = await makeCourse("TRN-A9", { start: "today + 60", end: "today + 60", deadline: "today + 50" });
    await asSuper();
    await db.query("update public.courses set target_department_ids = array[$1::uuid] where id = $2", [PHA, course]);
    await as(U.nurse3);
    await rejects(apply(course), /selected departments/);
    await as(U.pharm);
    assert.equal((await apply(course)).status, "pending_hod", "no RO and no HOD: goes to HOD stage handled by HR");
  });
});

describe("waiting list", () => {
  it("waitlists when full and promotes FIFO when a seat frees", async () => {
    const course = await makeCourse("TRN-W1", { max: 2, start: "today + 70", end: "today + 70", deadline: "today + 60" });
    await as(U.nurse1); const a1 = await apply(course);
    await as(U.nurse2); const a2 = await apply(course);
    await as(U.nurse3); const a3 = await apply(course);
    await as(U.nurse4); const a4 = await apply(course);
    assert.equal(a2.status, "pending_ro");
    assert.equal(a3.status, "waitlisted");
    assert.equal(a4.status, "waitlisted");
    await as(U.nurse4);
    assert.equal((await one<{ p: number }>("select public.waitlist_position($1) as p", [a4.id])).p, 2);
    // another employee's place is not revealed
    assert.equal((await one<{ p: number }>("select public.waitlist_position($1) as p", [a3.id])).p, 0);
    await as(U.nurse1);
    await one("select * from public.withdraw_application($1, 'Changed plans')", [a1.id]);
    await as(U.nurse4);
    assert.equal((await one<{ p: number }>("select public.waitlist_position($1) as p", [a4.id])).p, 1);
    await asSuper();
    const rows = await q<{ id: string; status: string; holds_seat: boolean }>(
      "select id, status, holds_seat from public.applications where id in ($1, $2)", [a3.id, a4.id]);
    const s3 = rows.find((r) => r.id === a3.id)!;
    const s4 = rows.find((r) => r.id === a4.id)!;
    assert.equal(s3.status, "pending_ro");
    assert.equal(s3.holds_seat, true);
    assert.equal(s4.status, "waitlisted");
    const c = await one<{ seats_taken: number }>("select seats_taken from public.courses where id = $1", [course]);
    assert.equal(c.seats_taken, 2);
  });

  it("rejection of a promoted applicant passes the seat on", async () => {
    await asSuper();
    const a3 = await one<{ id: string }>("select a.id from public.applications a join public.employees e on e.id = a.employee_id where a.course_id = $1 and e.employee_no = 'E-NURSE3'", [C["TRN-W1"]]);
    await as(U.manager);
    await decide(a3.id, "reject", "Needed on ward");
    await asSuper();
    const a4 = await one<{ status: string }>("select a.status from public.applications a join public.employees e on e.id = a.employee_id where a.course_id = $1 and e.employee_no = 'E-NURSE4'", [C["TRN-W1"]]);
    assert.equal(a4.status, "pending_ro");
  });

  it("raising capacity promotes from the waiting list", async () => {
    const course = await makeCourse("TRN-W2", { max: 1, start: "today + 75", end: "today + 75", deadline: "today + 60" });
    await as(U.nurse1); await apply(course);
    await as(U.nurse2); const w = await apply(course);
    assert.equal(w.status, "waitlisted");
    await as(U.hr);
    await db.query("update public.courses set max_participants = 2 where id = $1", [course]);
    await asSuper();
    assert.equal((await one<{ status: string }>("select status from public.applications where id = $1", [w.id])).status, "pending_ro");
  });

  it("capacity cannot drop below seats taken", async () => {
    await as(U.hr);
    await rejects(db.query("update public.courses set max_participants = 1 where id = $1", [C["TRN-W2"]]), /cannot be lower/);
  });
});

describe("budget", () => {
  it("over-budget HOD approval needs a justification", async () => {
    const course = await makeCourse("TRN-B1", { fee: 5000, start: "today + 80", end: "today + 80", deadline: "today + 60" });
    await as(U.nurse3);
    const app = await apply(course);
    await as(U.manager);
    await decide(app.id, "approve");
    await as(U.hod);
    await assert.rejects(decide(app.id, "approve"), (e: Error & { hint?: string }) => {
      assert.match(e.message, /budget/);
      assert.equal(e.hint, "budget_justification_required");
      return true;
    });
    const r = await decide(app.id, "approve", undefined, "Accreditation requirement for the ward");
    assert.equal(r.status, "approved");
    await as(U.hod);
    const b = await one<{ remaining: string; committed_uninvoiced: string }>("select * from public.budget_summary(extract(year from private.today() + 80)::int) where department_name = 'Nursing'");
    assert.ok(Number(b.remaining) < 0);
  });

  it("invoiced fees are not double counted and duplicate invoices are blocked", async () => {
    await as(U.hr);
    const year = (await one<{ y: number }>("select extract(year from private.today() + 80)::int y")).y;
    const before = await one<{ remaining: string }>("select remaining from public.budget_summary($1) where department_name = 'Nursing'", [year]);
    await db.query(
      `insert into public.expenditures (department_id, fiscal_year, kind, course_id, description, amount, grant_amount, funding_source, invoice_no)
       values ($1, $2, 'course_fee', $3, 'Invoice for TRN-B1', 5000, 1000, 'SkillsFuture', 'INV-001')`,
      [NUR, year, C["TRN-B1"]]);
    const after = await one<{ remaining: string; grants: string }>("select remaining, grants from public.budget_summary($1) where department_name = 'Nursing'", [year]);
    assert.equal(Number(after.remaining) - Number(before.remaining), 1000, "grant reduces net spend; committed fee replaced by invoice");
    await rejects(db.query(
      `insert into public.expenditures (department_id, fiscal_year, kind, description, amount, invoice_no)
       values ($1, $2, 'other', 'Duplicate', 10, 'inv-001')`, [NUR, year]), /duplicate key/);
  });
});

describe("withdrawal rules", () => {
  it("blocks employee withdrawal of approved training inside the cutoff, HR can withdraw with a charge once", async () => {
    const course = await makeCourse("TRN-X1", { fee: 300, start: "today + 3", end: "today + 3", deadline: "today + 1" });
    await as(U.nurse4);
    const app = await apply(course);
    await as(U.manager); await decide(app.id, "approve");
    await as(U.hod); await decide(app.id, "approve");
    await as(U.nurse4);
    await rejects(one("select * from public.withdraw_application($1, null)", [app.id]), /up to 7 days before/);
    await as(U.hr);
    await rejects(one("select * from public.withdraw_application($1, null, 50)", [app.id]), /reason/);
    await rejects(one("select * from public.withdraw_application($1, 'Sick leave', 400)", [app.id]), /more than the course fee/);
    const w = await one<{ status: string }>("select * from public.withdraw_application($1, 'Sick leave', 150)", [app.id]);
    assert.equal(w.status, "withdrawn");
    const x = await one<{ amount: string; kind: string }>("select amount, kind from public.expenditures where application_id = $1", [app.id]);
    assert.equal(x.kind, "cancellation_charge");
    assert.equal(Number(x.amount), 150);
    await rejects(one("select * from public.withdraw_application($1, 'again', 10)", [app.id]), /no longer be withdrawn/);
  });
});

let reqId = "";
let appId = "";
describe("attendance, records and compliance", () => {
  it("records attendance for training that has taken place", async () => {
    await asSuper();
    reqId = (await one<{ id: string }>(
      "insert into public.mandatory_requirements (code, name, validity_months, applies_to_all) values ('BCLS', 'Basic Cardiac Life Support', 24, true) returning id")).id;
    const course = await makeCourse("TRN-R1", { requirement: reqId, validity: 24, start: "today - 2", end: "today - 1", deadline: "today - 5" });
    appId = (await one<{ id: string }>(
      `insert into public.applications (course_id, employee_id, department_id, status, holds_seat, cost, fiscal_year)
       values ($1, $2, $3, 'approved', true, 100, extract(year from private.today())::int) returning id`, [course, E.nurse1, NUR])).id;
    const future = C["TRN-A1"];
    await as(U.hr);
    await rejects(one("select public.record_attendance($1, $2)", [future, JSON.stringify([{ application_id: appId, attendance: "attended" }])]), /once the training has started/);
    await rejects(one("select public.record_attendance($1, $2)", [course, JSON.stringify([{ application_id: appId, attendance: "attended", actual_hours: 9 }])]), /between 0 and 7.5/);
    await one("select public.record_attendance($1, $2)", [course, JSON.stringify([{ application_id: appId, attendance: "attended" }])]);
    const rec = await one<{ actual_hours: string; certificate_expires_on: string }>("select actual_hours, certificate_expires_on::text from public.training_records where application_id = $1", [appId]);
    assert.equal(Number(rec.actual_hours), 7.5);
    assert.ok(rec.certificate_expires_on);
    const app = await one<{ status: string }>("select status from public.applications where id = $1", [appId]);
    assert.equal(app.status, "completed");
  });

  it("compliance reflects completed mandatory training", async () => {
    await as(U.nurse1);
    const rows = await q<{ status: string; employee_name: string }>("select * from public.get_compliance()");
    assert.equal(rows.length, 1, "an employee sees only their own compliance");
    assert.equal(rows[0].status, "completed");
    await as(U.hr);
    const all = await q<{ status: string }>("select * from public.get_compliance()");
    assert.ok(all.length >= 8);
    assert.ok(all.filter((r) => r.status === "pending").length >= 7);
  });

  it("corrections need a reason and are audited", async () => {
    await as(U.hr);
    const rec = await one<{ id: string }>("select id from public.training_records where application_id = $1", [appId]);
    await rejects(one("select public.correct_training_record($1, 'incomplete', 4, null, null, null, '')", [rec.id]), /reason/);
    await one("select public.correct_training_record($1, 'incomplete', 4, null, null, 'Left at lunch', 'Sign-out sheet reviewed')", [rec.id]);
    const log = await one<{ reason: string }>("select reason from public.audit_logs where table_name = 'training_records' and record_id = $1 order by id desc limit 1", [rec.id]);
    assert.equal(log.reason, "Sign-out sheet reviewed");
    const app = await one<{ status: string }>("select status from public.applications where id = $1", [appId]);
    assert.equal(app.status, "approved");
  });
});

describe("access control (RLS)", () => {
  it("employees only see their own applications; RO sees team; HOD sees department", async () => {
    await as(U.nurse2);
    const own = await q<{ employee_id: string }>("select employee_id from public.applications");
    assert.ok(own.length > 0 && own.every((r) => r.employee_id === E.nurse2));
    await as(U.manager);
    const team = await q<{ employee_id: string }>("select employee_id from public.applications");
    assert.ok(team.some((r) => r.employee_id === E.nurse1) && team.some((r) => r.employee_id === E.nurse2));
    await as(U.pharm);
    const p = await q<{ employee_id: string }>("select employee_id from public.applications");
    assert.ok(p.every((r) => r.employee_id === E.pharm));
  });

  it("blocks direct writes to workflow tables", async () => {
    await as(U.nurse1);
    await rejects(db.query("insert into public.applications (course_id, employee_id, department_id, status, fiscal_year) values ($1, $2, $3, 'approved', 2026)", [C["TRN-A4"], E.nurse1, NUR]), /permission denied/);
    await rejects(db.query("update public.training_records set actual_hours = 99"), /permission denied/);
    await rejects(db.query("update public.courses set seats_taken = 0"), /permission denied/);
  });

  it("non-HR users cannot change reference data or employees", async () => {
    await as(U.nurse1);
    const r = await db.query("update public.employees set is_hr_admin = true where user_id = $1", [U.nurse1]);
    assert.equal(r.affectedRows, 0);
    const c = await db.query("update public.courses set title = 'Hacked' where id = $1", [C["TRN-A1"]]);
    assert.equal(c.affectedRows, 0);
    await rejects(db.query("insert into public.departments (code, name) values ('XX', 'Fake')"), /row-level security/);
  });

  it("hides budgets, audit logs and other people's data", async () => {
    await as(U.nurse1);
    assert.equal((await q("select * from public.budgets")).length, 0);
    assert.equal((await q("select * from public.audit_logs")).length, 0);
    assert.equal((await q("select * from public.employees")).length, 1);
    assert.equal((await q("select * from public.courses where status = 'draft'")).length, 0);
    await rejects(one("select public.dashboard_stats(private.today() - 30, private.today(), null)"), /Only HR and heads/);
    await as(U.hod);
    assert.ok((await q("select * from public.budgets")).length > 0);
    assert.equal((await q("select * from public.employees")).length, 6);
  });

  it("HR cannot remove their own HR access", async () => {
    await as(U.hr);
    await rejects(db.query("update public.employees set is_hr_admin = false where user_id = $1", [U.hr]), /your own HR access/);
  });

  it("reporting lines cannot loop", async () => {
    await as(U.hr);
    await rejects(db.query("update public.employees set reporting_officer_id = $1 where id = $2", [E.nurse1, E.manager]), /loop/);
  });

  it("anon has no access", async () => {
    await db.exec("reset role; set role anon;");
    await rejects(db.query("select * from public.courses"), /permission denied/);
    await rejects(db.query("select public.apply_for_course($1)", [C["TRN-A1"]]), /permission denied/);
    await asSuper();
  });
});

describe("course cancellation, reminders, dashboard", () => {
  it("course cancellation goes through cancel_course and notifies everyone", async () => {
    await as(U.hr);
    await rejects(db.query("update public.courses set status = 'cancelled' where id = $1", [C["TRN-W1"]]), /Cancel course/);
    const n = await one<{ cancel_course: number }>("select public.cancel_course($1, 'Trainer unavailable')", [C["TRN-W1"]]);
    assert.ok(n.cancel_course >= 2);
    await asSuper();
    const left = await one<{ count: number }>("select count(*)::int count from public.applications where course_id = $1 and status not in ('withdrawn', 'rejected')", [C["TRN-W1"]]);
    assert.equal(left.count, 0);
  });

  it("reminders are idempotent", async () => {
    await asSuper();
    await db.query("update public.training_records set attendance = 'attended', actual_hours = 7.5, certificate_expires_on = private.today() + 30 where application_id = $1", [appId]);
    await as(U.hr);
    const first = await one<{ run_reminders: { created: number } }>("select public.run_reminders()");
    assert.ok(first.run_reminders.created > 0);
    const second = await one<{ run_reminders: { created: number } }>("select public.run_reminders()");
    assert.equal(second.run_reminders.created, 0);
    await as(U.nurse1);
    assert.ok((await q("select * from public.notifications where kind = 'certificate_expiry'")).length === 1);
    await rejects(one("select public.run_reminders()"), /Only HR/);
  });

  it("dashboard figures add up", async () => {
    await as(U.hr);
    const s = (await one<{ dashboard_stats: Record<string, unknown> }>(
      "select public.dashboard_stats(private.today() - 365, private.today() + 365, null)")).dashboard_stats;
    assert.equal(s.total_employees, 8);
    assert.equal(Number(s.total_training_hours), 7.5);
    assert.ok(Array.isArray(s.departments));
    await as(U.hod);
    await rejects(one("select public.dashboard_stats(private.today() - 30, private.today(), $1)", [PHA]), /own department/);
  });

  it("notifications can be marked read only by their owner", async () => {
    await as(U.nurse1);
    const r = await one<{ mark_notifications_read: number }>("select public.mark_notifications_read(null)");
    assert.ok(r.mark_notifications_read > 0);
    await asSuper();
    const unread = await one<{ count: number }>("select count(*)::int count from public.notifications where recipient_id = $1 and read_at is null", [E.manager]);
    assert.ok(unread.count > 0);
  });
});
