export type AppStatus = "pending_ro" | "pending_hod" | "approved" | "rejected" | "waitlisted" | "withdrawn" | "completed";
export type Attendance = "attended" | "absent" | "incomplete";
export type CourseStatus = "draft" | "published" | "cancelled";
export type Delivery = "internal" | "external";
export type PaymentStatus = "unpaid" | "partially_paid" | "paid";
export type ExpenditureKind = "course_fee" | "cancellation_charge" | "other";
export type EmailStatus = "pending" | "not_configured" | "sent" | "failed";
export type ComplianceStatus = "completed" | "expiring" | "expired" | "pending";

export interface Department {
  id: string;
  code: string;
  name: string;
  hod_id: string | null;
}
export interface NamedRow {
  id: string;
  name: string;
}

export interface Employee {
  id: string;
  user_id: string | null;
  employee_no: string;
  full_name: string;
  email: string;
  phone: string | null;
  department_id: string;
  job_role_id: string | null;
  designation: string;
  reporting_officer_id: string | null;
  hire_date: string;
  is_active: boolean;
  is_hr_admin: boolean;
  must_change_password: boolean;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  description: string;
  category_id: string;
  delivery: Delivery;
  is_mandatory: boolean;
  requirement_id: string | null;
  provider: string;
  start_date: string;
  end_date: string;
  start_time: string;
  end_time: string;
  venue: string;
  max_participants: number;
  seats_taken: number;
  fee: number;
  training_hours: number;
  registration_deadline: string;
  certificate_validity_months: number | null;
  target_department_ids: string[];
  target_job_role_ids: string[];
  status: CourseStatus;
  cancelled_reason: string | null;
}

export interface Application {
  id: string;
  course_id: string;
  employee_id: string;
  department_id: string;
  status: AppStatus;
  holds_seat: boolean;
  ro_id: string | null;
  hod_id: string | null;
  cost: number;
  fiscal_year: number;
  justification: string | null;
  waitlisted_at: string | null;
  submitted_at: string;
  decided_at: string | null;
  updated_at: string;
}

export interface ApplicationEvent {
  id: number;
  application_id: string;
  actor_name: string;
  action: string;
  from_status: AppStatus | null;
  to_status: AppStatus | null;
  comment: string | null;
  created_at: string;
}

export interface TrainingRecord {
  id: string;
  employee_id: string;
  application_id: string | null;
  course_id: string | null;
  requirement_id: string | null;
  category_id: string | null;
  title: string;
  provider: string | null;
  start_date: string;
  end_date: string;
  attendance: Attendance;
  actual_hours: number;
  certificate_path: string | null;
  certificate_issued_on: string | null;
  certificate_expires_on: string | null;
  remarks: string | null;
}

export interface Requirement {
  id: string;
  code: string;
  name: string;
  description: string;
  validity_months: number | null;
  due_within_days: number;
  applies_to_all: boolean;
  department_ids: string[];
  job_role_ids: string[];
  designations: string[];
  is_active: boolean;
}

export interface ComplianceRow {
  employee_id: string;
  employee_name: string;
  employee_no: string;
  designation: string;
  department_id: string;
  department_name: string;
  requirement_id: string;
  requirement_name: string;
  status: ComplianceStatus;
  completed_on: string | null;
  expires_on: string | null;
  due_date: string | null;
  is_overdue: boolean;
  is_registered: boolean;
}

export interface BudgetSummary {
  department_id: string;
  department_name: string;
  budget: number;
  approved_cost: number;
  pending_cost: number;
  actual_spend: number;
  grants: number;
  committed_uninvoiced: number;
  remaining: number;
}

export interface Expenditure {
  id: string;
  department_id: string;
  fiscal_year: number;
  kind: ExpenditureKind;
  course_id: string | null;
  application_id: string | null;
  description: string;
  amount: number;
  grant_amount: number;
  funding_source: string | null;
  invoice_no: string | null;
  invoice_date: string | null;
  payment_status: PaymentStatus;
  paid_on: string | null;
  created_at: string;
}

export interface Notification {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  email_status: EmailStatus;
  email_error: string | null;
  emailed_at: string | null;
  created_at: string;
}

export interface DashboardStats {
  total_employees: number;
  total_courses: number;
  upcoming_sessions: number;
  pending_approvals: number;
  pending_ro: number;
  pending_hod: number;
  total_training_hours: number;
  compliance_total: number;
  compliance_ok: number;
  compliance_rate: number | null;
  outstanding_mandatory: number;
  expiring_certificates: number;
  expired_certificates: number;
  budget: number;
  expenditure: number;
  grants: number;
  committed: number;
  remaining_budget: number;
  attendance_rate: number | null;
  attendance_counts: { attended: number; absent: number; incomplete: number };
  departments: { id: string; name: string; headcount: number; participants: number; hours: number; compliance_rate: number | null }[];
  monthly: { month: string; hours: number; spend: number }[];
  categories: { name: string; hours: number }[];
}

export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string>; hint?: string };
