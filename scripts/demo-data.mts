// Fictional demo data for Silverleaf General Hospital. All names, emails and numbers are made up.
// Used by scripts/db.mts (real database) and tests/db/seed.test.mts (PGlite).
/* eslint-disable @typescript-eslint/no-explicit-any */
export type Query = (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;


export const DEMO_ACCOUNTS = {
  employee: "demo.employee@example.com",
  ro: "demo.ro@example.com",
  hod: "demo.hod@example.com",
  hr: "demo.hr@example.com",
};

let seed = 20261211;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];

const FIRST = ["Aisha", "Benjamin", "Chloe", "Darren", "Elaine", "Farid", "Grace", "Hui Min", "Imran", "Jasmine", "Kumar",
  "Li Ting", "Marcus", "Nadia", "Oliver", "Priya", "Qi Xuan", "Rachel", "Siti", "Terence", "Uma", "Vincent", "Wei Ling",
  "Xavier", "Yusof", "Zara", "Arjun", "Bee Lian", "Cheryl", "Daniel", "Esther", "Faizal", "Germaine", "Hafiz", "Irene"];
const LAST = ["Tan", "Lim", "Ng", "Rahman", "Pillai", "Wong", "Goh", "Chua", "Ismail", "Nair", "Lee", "Teo", "Koh", "Abdullah",
  "Menon", "Ong", "Sim", "Yeo", "Hassan", "Fernandez", "Chong", "Low", "Raj", "Seah", "Kaur"];


export async function insertDemoData(q: Query, userIds: Record<string, string>) {
  const id = async (sql: string, params: unknown[] = []) => (await q(sql, params)).rows[0].id as string;
    const depts = [
      ["NUR", "Nursing"], ["EMD", "Emergency Medicine"], ["PHA", "Pharmacy"],
      ["RAD", "Radiology"], ["REH", "Rehabilitation"], ["HR", "Human Resources"],
    ];
    const D: Record<string, string> = {};
    for (const [code, name] of depts) D[code] = await id("insert into public.departments (code, name) values ($1, $2) returning id", [code, name]);

    const roles = ["Registered Nurse", "Enrolled Nurse", "Nurse Manager", "Medical Officer", "Consultant", "Pharmacist",
      "Pharmacy Technician", "Radiographer", "Physiotherapist", "Occupational Therapist", "HR Executive", "Administrator"];
    const R: Record<string, string> = {};
    for (const r of roles) R[r] = await id("insert into public.job_roles (name) values ($1) returning id", [r]);

    const cats = ["Clinical Skills", "Patient Safety", "Infection Control", "Leadership and Management",
      "Compliance and Regulatory", "Digital Health", "Allied Health Practice"];
    const K: Record<string, string> = {};
    for (const c of cats) K[c] = await id("insert into public.training_categories (name) values ($1) returning id", [c]);

    // Employees ------------------------------------------------------------------------------
    let empNo = 1001;
    const E: { id: string; dept: string; role: string; ro: string | null }[] = [];
    const addEmp = async (o: { name?: string; email?: string; dept: string; role: string; designation: string;
      ro?: string | null; userId?: string; hr?: boolean; hired?: string }) => {
      const name = o.name ?? `${pick(FIRST)} ${pick(LAST)}`;
      const email = o.email ?? `${name.toLowerCase().replace(/[^a-z]+/g, ".")}.${empNo}@example.com`;
      const row = await id(
        `insert into public.employees (user_id, employee_no, full_name, email, phone, department_id, job_role_id, designation,
          reporting_officer_id, hire_date, is_hr_admin)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, coalesce($10::date, current_date - (($11::int) * interval '1 day'))::date, $12) returning id`,
        [o.userId ?? null, `SLH-${empNo++}`, name, email, `+65 9${String(Math.floor(rand() * 9e6) + 1e6)}`, D[o.dept], R[o.role],
          o.designation, o.ro ?? null, o.hired ?? null, Math.floor(200 + rand() * 3000), o.hr ?? false]);
      E.push({ id: row, dept: o.dept, role: o.role, ro: o.ro ?? null });
      return row;
    };

    const hodNur = await addEmp({ name: "Margaret Lim", email: DEMO_ACCOUNTS.hod, dept: "NUR", role: "Nurse Manager", designation: "Director of Nursing", userId: userIds.hod });
    const roNur = await addEmp({ name: "Daniel Koh", email: DEMO_ACCOUNTS.ro, dept: "NUR", role: "Nurse Manager", designation: "Nurse Manager, Ward 7A", ro: hodNur, userId: userIds.ro });
    const demoEmp = await addEmp({ name: "Aisha Rahman", email: DEMO_ACCOUNTS.employee, dept: "NUR", role: "Registered Nurse", designation: "Staff Nurse", ro: roNur, userId: userIds.employee });
    const hrHead = await addEmp({ name: "Priya Nair", email: DEMO_ACCOUNTS.hr, dept: "HR", role: "HR Executive", designation: "HR Manager, Learning and Development", userId: userIds.hr, hr: true });
    const roNur2 = await addEmp({ dept: "NUR", role: "Nurse Manager", designation: "Nurse Manager, Ward 9B", ro: hodNur });
    for (let i = 0; i < 6; i++) await addEmp({ dept: "NUR", role: i % 3 === 2 ? "Enrolled Nurse" : "Registered Nurse", designation: i % 3 === 2 ? "Enrolled Nurse" : "Staff Nurse", ro: roNur });
    for (let i = 0; i < 5; i++) await addEmp({ dept: "NUR", role: "Registered Nurse", designation: i === 0 ? "Senior Staff Nurse" : "Staff Nurse", ro: roNur2 });

    const hodEmd = await addEmp({ dept: "EMD", role: "Consultant", designation: "Head, Emergency Medicine" });
    const roEmd = await addEmp({ dept: "EMD", role: "Consultant", designation: "Senior Consultant", ro: hodEmd });
    for (let i = 0; i < 5; i++) await addEmp({ dept: "EMD", role: i < 3 ? "Medical Officer" : "Registered Nurse", designation: i < 3 ? "Medical Officer" : "Staff Nurse", ro: roEmd });

    const hodPha = await addEmp({ dept: "PHA", role: "Pharmacist", designation: "Chief Pharmacist" });
    for (let i = 0; i < 4; i++) await addEmp({ dept: "PHA", role: i < 2 ? "Pharmacist" : "Pharmacy Technician", designation: i < 2 ? "Pharmacist" : "Pharmacy Technician", ro: hodPha });

    const hodRad = await addEmp({ dept: "RAD", role: "Radiographer", designation: "Principal Radiographer" });
    for (let i = 0; i < 4; i++) await addEmp({ dept: "RAD", role: "Radiographer", designation: "Radiographer", ro: hodRad });

    const hodReh = await addEmp({ dept: "REH", role: "Physiotherapist", designation: "Head, Rehabilitation" });
    for (let i = 0; i < 4; i++) await addEmp({ dept: "REH", role: i < 2 ? "Physiotherapist" : "Occupational Therapist", designation: i < 2 ? "Physiotherapist" : "Occupational Therapist", ro: hodReh });

    for (let i = 0; i < 2; i++) await addEmp({ dept: "HR", role: "HR Executive", designation: "HR Executive", ro: hrHead });

    for (const [code, hod] of [["NUR", hodNur], ["EMD", hodEmd], ["PHA", hodPha], ["RAD", hodRad], ["REH", hodReh], ["HR", hrHead]]) {
      await q("update public.departments set hod_id = $1 where code = $2", [hod, code]);
    }

    // Mandatory requirements ------------------------------------------------------------------
    const clinicalRoles = ["Registered Nurse", "Enrolled Nurse", "Nurse Manager", "Medical Officer", "Consultant"].map((r) => R[r]);
    const REQ: Record<string, string> = {};
    REQ.BCLS = await id(`insert into public.mandatory_requirements (code, name, description, validity_months, due_within_days, job_role_ids)
      values ('BCLS', 'Basic Cardiac Life Support', 'CPR and AED certification for clinical staff.', 24, 90, $1) returning id`, [clinicalRoles]);
    REQ.IPC = await id(`insert into public.mandatory_requirements (code, name, description, validity_months, due_within_days, applies_to_all)
      values ('IPC', 'Infection Prevention and Control', 'Hand hygiene, PPE and isolation precautions.', 12, 60, true) returning id`);
    REQ.FIRE = await id(`insert into public.mandatory_requirements (code, name, description, validity_months, due_within_days, applies_to_all)
      values ('FIRE', 'Fire Safety and Evacuation', 'Fire response, extinguisher use and evacuation routes.', 24, 90, true) returning id`);
    REQ.MED = await id(`insert into public.mandatory_requirements (code, name, description, validity_months, due_within_days, department_ids)
      values ('MEDSAFE', 'Medication Safety', 'High-alert medications and safe administration.', 24, 120, $1) returning id`, [[D.NUR, D.PHA, D.EMD]]);
    REQ.PDPA = await id(`insert into public.mandatory_requirements (code, name, description, validity_months, due_within_days, applies_to_all)
      values ('PDPA', 'Data Protection Essentials', 'Handling patient and staff personal data.', 36, 90, true) returning id`);

    // Courses ---------------------------------------------------------------------------------
    type CourseSpec = { code: string; title: string; cat: string; delivery: "internal" | "external"; req?: string; provider: string;
      start: number; days?: number; st: string; et: string; venue: string; max: number; fee: number; hours: number;
      deadline: number; validity?: number; depts?: string[]; status?: string; desc: string };
    const specs: CourseSpec[] = [
      { code: "BCLS-2601", title: "Basic Cardiac Life Support (BCLS + AED)", cat: "Clinical Skills", delivery: "internal", req: "BCLS", provider: "Silverleaf Resuscitation Centre", start: -120, st: "08:30", et: "17:30", venue: "Simulation Lab, Level 3", max: 12, fee: 0, hours: 8, deadline: -130, validity: 24, desc: "Hands-on adult CPR, AED use and choking management, with a practical assessment." },
      { code: "IPC-2602", title: "Infection Prevention and Control Refresher", cat: "Infection Control", delivery: "internal", req: "IPC", provider: "Silverleaf Infection Control Unit", start: -75, st: "14:00", et: "17:00", venue: "Lecture Theatre 1", max: 40, fee: 0, hours: 3, deadline: -80, validity: 12, desc: "Standard and transmission-based precautions, hand hygiene audit results and PPE practice." },
      { code: "LEAD-2603", title: "Leading Clinical Teams", cat: "Leadership and Management", delivery: "external", provider: "Lion City Healthcare Academy", start: -40, days: 1, st: "09:00", et: "17:00", venue: "Lion City Healthcare Academy, Novena", max: 20, fee: 850, hours: 14, deadline: -55, desc: "Delegation, difficult conversations and roster planning for ward leaders." },
      { code: "FIRE-2604", title: "Fire Safety and Evacuation Drill", cat: "Compliance and Regulatory", delivery: "internal", req: "FIRE", provider: "Silverleaf Facilities Safety", start: -20, st: "10:00", et: "12:00", venue: "Training Room B2", max: 30, fee: 0, hours: 2, deadline: -25, validity: 24, desc: "Fire response procedures, extinguisher practice and ward evacuation routes." },
      { code: "BCLS-2605", title: "Basic Cardiac Life Support (BCLS + AED)", cat: "Clinical Skills", delivery: "internal", req: "BCLS", provider: "Silverleaf Resuscitation Centre", start: 12, st: "08:30", et: "17:30", venue: "Simulation Lab, Level 3", max: 3, fee: 0, hours: 8, deadline: 5, validity: 24, desc: "Hands-on adult CPR, AED use and choking management, with a practical assessment." },
      { code: "MED-2606", title: "High-Alert Medication Safety", cat: "Patient Safety", delivery: "internal", req: "MED", provider: "Silverleaf Pharmacy", start: 18, st: "14:00", et: "17:30", venue: "Lecture Theatre 2", max: 35, fee: 0, hours: 3.5, deadline: 11, validity: 24, depts: ["NUR", "PHA", "EMD"], desc: "Insulin, anticoagulants, opioids and concentrated electrolytes: error patterns and safeguards." },
      { code: "WND-2607", title: "Advanced Wound Care Management", cat: "Clinical Skills", delivery: "external", provider: "Straits Wound Care Institute", start: 26, days: 1, st: "09:00", et: "17:00", venue: "Straits Wound Care Institute, Outram", max: 16, fee: 1200, hours: 14, deadline: 14, validity: 36, depts: ["NUR"], desc: "Assessment, dressing selection and negative pressure therapy for complex wounds." },
      { code: "PDPA-2608", title: "Data Protection Essentials for Healthcare", cat: "Compliance and Regulatory", delivery: "internal", req: "PDPA", provider: "Silverleaf Data Protection Office", start: 9, st: "15:00", et: "16:30", venue: "Online (Teams)", max: 100, fee: 0, hours: 1.5, deadline: 7, validity: 36, desc: "Collecting, using and disclosing personal data under hospital policy." },
      { code: "TRI-2609", title: "Emergency Triage Course", cat: "Clinical Skills", delivery: "external", provider: "National Emergency Care College", start: 33, days: 2, st: "08:30", et: "17:30", venue: "NECC Campus, Jurong East", max: 12, fee: 1650, hours: 24, deadline: 20, depts: ["EMD", "NUR"], desc: "Five-level triage scale, paediatric triage and mass casualty sorting." },
      { code: "DIG-2610", title: "Electronic Medical Records: Clinical Documentation", cat: "Digital Health", delivery: "internal", provider: "Silverleaf Clinical Informatics", start: 21, st: "09:30", et: "12:30", venue: "IT Training Room, Level 2", max: 18, fee: 0, hours: 3, deadline: 15, desc: "Structured notes, order sets and discharge summaries in the EMR." },
      { code: "IPC-2611", title: "Infection Prevention and Control Refresher", cat: "Infection Control", delivery: "internal", req: "IPC", provider: "Silverleaf Infection Control Unit", start: 40, st: "14:00", et: "17:00", venue: "Lecture Theatre 1", max: 40, fee: 0, hours: 3, deadline: 33, validity: 12, desc: "Standard and transmission-based precautions, hand hygiene audit results and PPE practice." },
      { code: "MSK-2612", title: "Musculoskeletal Ultrasound Basics", cat: "Allied Health Practice", delivery: "external", provider: "Asia Pacific Sonography School", start: 47, days: 1, st: "09:00", et: "17:00", venue: "APSS, Tanjong Pagar", max: 10, fee: 980, hours: 14, deadline: 30, depts: ["RAD", "REH"], desc: "Scanning technique for shoulder, knee and ankle with supervised practice." },
      { code: "COACH-2613", title: "Clinical Preceptorship and Coaching", cat: "Leadership and Management", delivery: "internal", provider: "Silverleaf Nursing Education", start: 60, st: "09:00", et: "13:00", venue: "Training Room A1", max: 20, fee: 0, hours: 4, deadline: 50, depts: ["NUR"], desc: "Supporting new nurses: feedback, competency sign-off and reflective practice.", status: "draft" },
      { code: "SIM-2614", title: "Paediatric Resuscitation Simulation", cat: "Clinical Skills", delivery: "external", provider: "Lion City Healthcare Academy", start: 15, st: "09:00", et: "17:00", venue: "Lion City Healthcare Academy, Novena", max: 10, fee: 720, hours: 8, deadline: 8, desc: "Team-based paediatric arrest scenarios with debriefing.", status: "cancelled" },
    ];
    const CID: Record<string, string> = {};
    const CS: Record<string, CourseSpec> = {};
    for (const s of specs) {
      CS[s.code] = s;
      CID[s.code] = await id(
        `insert into public.courses (code, title, description, category_id, delivery, is_mandatory, requirement_id, provider,
          start_date, end_date, start_time, end_time, venue, max_participants, fee, training_hours, registration_deadline,
          certificate_validity_months, target_department_ids, status, cancelled_reason, created_by)
         values ($1, $2, $3, $4, $5, $6, $7, $8, current_date + $9::int, current_date + $9::int + $10::int, $11, $12, $13, $14, $15, $16,
          current_date + $17::int, $18, $19, $20, $21, $22) returning id`,
        [s.code, s.title, s.desc, K[s.cat], s.delivery, !!s.req, s.req ? REQ[s.req] : null, s.provider, s.start, s.days ?? 0,
          s.st, s.et, s.venue, s.max, s.fee, s.hours, s.deadline, s.validity ?? null, (s.depts ?? []).map((d) => D[d]),
          s.status === "cancelled" ? "published" : (s.status ?? "published"), null, hrHead]);
    }
    await q("select set_config('app.via_rpc', 'cancel_course', false)");
    await q("update public.courses set status = 'cancelled', cancelled_reason = 'Trainer unavailable on the scheduled date' where code = 'SIM-2614'");
    await q("select set_config('app.via_rpc', '', false)");

    // Applications ----------------------------------------------------------------------------
    const deptHod: Record<string, string> = { NUR: hodNur, EMD: hodEmd, PHA: hodPha, RAD: hodRad, REH: hodReh, HR: hrHead };
    const addApp = async (emp: { id: string; dept: string; ro: string | null }, code: string, status: string, extra: { waitMins?: number } = {}) => {
      const s = CS[code];
      const holds = ["pending_ro", "pending_hod", "approved", "completed"].includes(status);
      const hod = deptHod[emp.dept] === emp.id ? null : deptHod[emp.dept];
      const appId = await id(
        `insert into public.applications (course_id, employee_id, department_id, status, holds_seat, ro_id, hod_id, cost, fiscal_year,
           waitlisted_at, submitted_at, decided_at)
         values ($1, $2, $3, $4::text::public.app_status, $5, $6, $7, $8, extract(year from current_date + $9::int)::int,
           case when $4::text = 'waitlisted' then now() - ($10::int * interval '1 minute') end,
           now() - (($11::int) * interval '1 hour'), case when $4::text in ('approved','completed','rejected') then now() - interval '2 days' end)
         returning id`,
        [CID[code], emp.id, D[emp.dept], status, holds, emp.ro, hod, s.fee, s.start, extra.waitMins ?? 0, Math.floor(24 + rand() * 300)]);
      const ev = async (action: string, from: string | null, to: string, actor: string | null, comment: string | null = null) =>
        q(`insert into public.application_events (application_id, actor_id, actor_name, action, from_status, to_status, comment)
           values ($1, $2, coalesce((select full_name from public.employees where id = $2), 'System'), $3, $4, $5, $6)`,
          [appId, actor, action, from, to, comment]);
      const first = emp.ro ? "pending_ro" : "pending_hod";
      if (status === "waitlisted") { await ev("waitlisted", null, "waitlisted", emp.id, "Course full."); return appId; }
      await ev("submitted", null, first, emp.id);
      if (status === "pending_ro" || (status === "pending_hod" && !emp.ro)) return appId;
      if (status === "rejected") { await ev("rejected_by_ro", "pending_ro", "rejected", emp.ro, "Ward is short-staffed that week. Please apply for the next run."); return appId; }
      if (emp.ro) await ev("approved_by_ro", "pending_ro", "pending_hod", emp.ro);
      if (status === "pending_hod") return appId;
      await ev("approved_by_hod", "pending_hod", "approved", hod);
      return appId;
    };

    const nurses = E.filter((e) => e.dept === "NUR" && e.role !== "Nurse Manager");
    const allStaff = E.filter((e) => e.id !== hrHead);
    const demo = E.find((e) => e.id === demoEmp)!;
    const ro = E.find((e) => e.id === roNur)!;

    // Past courses with attendance
    const pastApps: { app: string; emp: string; code: string; attendance: string }[] = [];
    for (const [code, pool, count] of [["BCLS-2601", E.filter((e) => clinicalRoles.includes(R[e.role])), 11], ["IPC-2602", allStaff, 30],
      ["LEAD-2603", E.filter((e) => /Manager|Consultant|Head|Chief|Principal|Senior/.test(e.role + e.id) || e.role === "Nurse Manager"), 6],
      ["FIRE-2604", allStaff, 24]] as const) {
      const chosen = [...pool].sort(() => rand() - 0.5).slice(0, count as number);
      if (code !== "LEAD-2603" && !chosen.includes(demo)) chosen[0] = demo;
      for (const emp of chosen) {
        const app = await addApp(emp, code, "approved");
        const r = rand();
        pastApps.push({ app, emp: emp.id, code, attendance: r < 0.86 ? "attended" : r < 0.95 ? "absent" : "incomplete" });
      }
    }
    for (const p of pastApps) {
      const s = CS[p.code];
      const hours = p.attendance === "attended" ? s.hours : p.attendance === "absent" ? 0 : Math.round(s.hours * 0.5 * 2) / 2;
      await q(
        `insert into public.training_records (employee_id, application_id, course_id, requirement_id, category_id, title, provider,
           start_date, end_date, attendance, actual_hours, certificate_issued_on, certificate_expires_on, recorded_by)
         select a.employee_id, a.id, c.id, c.requirement_id, c.category_id, c.title, c.provider, c.start_date, c.end_date, $2::text::public.attendance_status, $3,
           case when $2::text = 'attended' then c.end_date end,
           case when $2::text = 'attended' and c.certificate_validity_months is not null then (c.end_date + make_interval(months => c.certificate_validity_months))::date end,
           $4
         from public.applications a join public.courses c on c.id = a.course_id where a.id = $1`,
        [p.app, p.attendance, hours, hrHead]);
      if (p.attendance === "attended") await q("update public.applications set status = 'completed' where id = $1", [p.app]);
    }

    // Older history (before joining the system), with some certificates expiring or expired
    for (const emp of allStaff) {
      if (rand() < 0.7) {
        const monthsAgo = Math.floor(6 + rand() * 30);
        await q(
          `insert into public.training_records (employee_id, requirement_id, category_id, title, provider, start_date, end_date, attendance,
             actual_hours, certificate_issued_on, certificate_expires_on, remarks, recorded_by)
           values ($1, $2, $3, 'Fire Safety and Evacuation', 'SCDF-approved provider', (current_date - ($4::int * interval '1 month'))::date,
             (current_date - ($4::int * interval '1 month'))::date, 'attended', 2, (current_date - ($4::int * interval '1 month'))::date,
             (current_date - ($4::int * interval '1 month') + interval '24 months')::date, 'Imported from previous records', $5)`,
          [emp.id, REQ.FIRE, K["Compliance and Regulatory"], monthsAgo, hrHead]);
      }
      if (rand() < 0.5) {
        const monthsAgo = Math.floor(8 + rand() * 7);
        await q(
          `insert into public.training_records (employee_id, requirement_id, category_id, title, provider, start_date, end_date, attendance,
             actual_hours, certificate_issued_on, certificate_expires_on, remarks, recorded_by)
           values ($1, $2, $3, 'Data Protection Essentials', 'Silverleaf Data Protection Office', (current_date - ($4::int * interval '1 month'))::date,
             (current_date - ($4::int * interval '1 month'))::date, 'attended', 1.5, (current_date - ($4::int * interval '1 month'))::date,
             (current_date - ($4::int * interval '1 month') + interval '36 months')::date, 'Imported from previous records', $5)`,
          [emp.id, REQ.PDPA, K["Compliance and Regulatory"], monthsAgo, hrHead]);
      }
    }
    // Demo employee: a BCLS certificate from an earlier cycle that expires within 60 days
    await q(
      `insert into public.training_records (employee_id, requirement_id, category_id, title, provider, start_date, end_date, attendance,
         actual_hours, certificate_issued_on, certificate_expires_on, remarks, recorded_by)
       values ($1, $2, $3, 'Advanced Cardiac Life Support', 'National Resuscitation Council', current_date - 700, current_date - 699, 'attended',
         16, current_date - 699, current_date + 35, 'External certificate verified by HR', $4)`,
      [demoEmp, null, K["Clinical Skills"], hrHead]);

    // Upcoming applications in every state
    await addApp(demo, "PDPA-2608", "approved");
    await addApp(demo, "WND-2607", "pending_hod");
    await addApp(demo, "DIG-2610", "pending_ro");
    for (const emp of nurses.filter((n) => n.id !== demoEmp).slice(0, 4)) await addApp(emp, "MED-2606", ["pending_ro", "pending_ro", "pending_hod", "approved"][nurses.indexOf(emp) % 4]);
    for (const [i, emp] of nurses.filter((n) => n.id !== demoEmp).slice(4, 9).entries()) {
      await addApp(emp, "BCLS-2605", i < 3 ? ["approved", "pending_hod", "pending_ro"][i] : "waitlisted", { waitMins: 100 - i * 10 });
    }
    await addApp(ro, "TRI-2609", "pending_ro");
    for (const emp of E.filter((e) => e.dept === "EMD").slice(2, 5)) await addApp(emp, "TRI-2609", "approved");
    for (const emp of E.filter((e) => e.dept === "RAD" || e.dept === "REH").slice(1, 4)) await addApp(emp, "MSK-2612", "pending_ro");
    for (const emp of nurses.slice(5, 8)) await addApp(emp, "DIG-2610", "rejected");
    for (const emp of E.filter((e) => e.dept === "PHA").slice(1, 3)) await addApp(emp, "MED-2606", "approved");

    await q("update public.courses c set seats_taken = (select count(*) from public.applications a where a.course_id = c.id and a.holds_seat)");

    // Budgets and expenditure -----------------------------------------------------------------
    const year = (await q("select extract(year from current_date)::int y")).rows[0].y as number;
    const budgets: Record<string, number> = { NUR: 60000, EMD: 45000, PHA: 18000, RAD: 20000, REH: 16000, HR: 8000 };
    for (const [code, amt] of Object.entries(budgets)) {
      for (const y of [year - 1, year, year + 1]) {
        await q("insert into public.budgets (department_id, fiscal_year, amount, notes) values ($1, $2, $3, $4)",
          [D[code], y, y === year + 1 ? amt * 1.05 : amt, y === year + 1 ? "Draft allocation" : "Approved by Finance"]);
      }
    }
    const leadYear = (await q("select extract(year from start_date)::int y from public.courses where code = 'LEAD-2603'")).rows[0].y;
    const leadApps = (await q(`select a.id, a.department_id from public.applications a join public.courses c on c.id = a.course_id
                               where c.code = 'LEAD-2603' and a.status in ('approved','completed')`)).rows;
    let inv = 4100;
    for (const a of leadApps) {
      await q(`insert into public.expenditures (department_id, fiscal_year, kind, course_id, application_id, description, amount, grant_amount,
                 funding_source, invoice_no, invoice_date, payment_status, paid_on, created_by)
               values ($1, $2, 'course_fee', $3, $4, 'Leading Clinical Teams course fee', 850, 425, 'SkillsFuture Enterprise Credit',
                 $5, current_date - 30, 'paid', current_date - 12, $6)`,
        [a.department_id, leadYear, CID["LEAD-2603"], a.id, `LCHA-INV-${inv++}`, hrHead]);
    }
    await q(`insert into public.expenditures (department_id, fiscal_year, kind, description, amount, funding_source, grant_amount,
               invoice_no, invoice_date, payment_status, created_by)
             values ($1, $2, 'other', 'Resuscitation manikin maintenance for BCLS training', 2400, null, 0, 'SLH-PO-77821', current_date - 60, 'unpaid', $3),
                    ($4, $2, 'other', 'Conference registration: Asia Pacific Emergency Medicine Congress', 3200, 'Hospital Development Fund', 1600, 'APEMC-2026-118', current_date - 90, 'partially_paid', $3)`,
      [D.NUR, year, hrHead, D.EMD]);

}
