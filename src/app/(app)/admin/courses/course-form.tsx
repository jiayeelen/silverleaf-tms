"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, NativeSelect, CheckboxList, FormError } from "@/components/form-controls";
import { Section } from "@/components/page-header";
import { useAction } from "@/components/use-action";
import { saveCourse } from "@/app/actions/courses";
import type { Course, NamedRow } from "@/lib/types";
import type { CourseInput } from "@/lib/schemas";

type Opt = NamedRow;

export function CourseForm({
  course,
  categories,
  departments,
  jobRoles,
  requirements,
  locked,
}: {
  course: Course | null;
  categories: Opt[];
  departments: Opt[];
  jobRoles: Opt[];
  requirements: Opt[];
  /** Applications exist: going back to draft is not allowed. */
  locked: boolean;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [v, setV] = useState<CourseInput>(() => ({
    code: course?.code ?? "",
    title: course?.title ?? "",
    description: course?.description ?? "",
    category_id: course?.category_id ?? "",
    delivery: course?.delivery ?? "internal",
    is_mandatory: course?.is_mandatory ?? false,
    requirement_id: course?.requirement_id ?? "",
    provider: course?.provider ?? "Silverleaf Learning Centre",
    start_date: course?.start_date ?? "",
    end_date: course?.end_date ?? "",
    start_time: course?.start_time?.slice(0, 5) ?? "09:00",
    end_time: course?.end_time?.slice(0, 5) ?? "17:00",
    venue: course?.venue ?? "",
    max_participants: course?.max_participants ?? 20,
    fee: course?.fee ?? 0,
    training_hours: course?.training_hours ?? 7,
    registration_deadline: course?.registration_deadline ?? "",
    certificate_validity_months: course?.certificate_validity_months ?? "",
    target_department_ids: course?.target_department_ids ?? [],
    target_job_role_ids: course?.target_job_role_ids ?? [],
    status: course?.status === "published" ? "published" : "draft",
  }));
  const set = <K extends keyof CourseInput>(k: K, val: CourseInput[K]) => setV((p) => ({ ...p, [k]: val }));
  const text = (k: keyof CourseInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(k, e.target.value as never);

  const submit = (status: "draft" | "published") => {
    setErrors({});
    setFormError(null);
    run(() => saveCourse(course?.id ?? null, { ...v, status }), {
      onSuccess: (r) => router.push(`/admin/courses/${r.data!.id}`),
      onError: (r) => {
        setErrors(r.fieldErrors ?? {});
        setFormError(r.error);
      },
    });
  };

  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        submit(course?.status === "published" ? "published" : "draft");
      }}
    >
      <Section title="Course details">
        <div className="grid gap-4 md:grid-cols-[12rem_1fr]">
          <Field label="Course code" required error={errors.code} hint="For example BCLS-2701">
            {(p) => <Input {...p} value={v.code} onChange={text("code")} maxLength={20} autoComplete="off" />}
          </Field>
          <Field label="Course title" required error={errors.title}>
            {(p) => <Input {...p} value={v.title} onChange={text("title")} maxLength={200} />}
          </Field>
        </div>
        <Field className="mt-4" label="Description" error={errors.description}>
          {(p) => <Textarea {...p} value={v.description} onChange={text("description")} rows={4} maxLength={5000} />}
        </Field>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <Field label="Category" required error={errors.category_id}>
            {(p) => (
              <NativeSelect {...p} value={v.category_id} onChange={text("category_id")}>
                <option value="">Choose a category</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </NativeSelect>
            )}
          </Field>
          <Field label="Training type" required error={errors.delivery}>
            {(p) => (
              <NativeSelect {...p} value={v.delivery} onChange={text("delivery")}>
                <option value="internal">Internal</option>
                <option value="external">External</option>
              </NativeSelect>
            )}
          </Field>
          <Field label="Provider" required error={errors.provider}>
            {(p) => <Input {...p} value={v.provider} onChange={text("provider")} maxLength={150} />}
          </Field>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-[auto_1fr] md:items-end">
          <label className="flex h-8 items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={v.is_mandatory} onChange={(e) => set("is_mandatory", e.target.checked)} />
            Mandatory training
          </label>
          {v.is_mandatory && (
            <Field label="Fulfils requirement" required error={errors.requirement_id}>
              {(p) => (
                <NativeSelect {...p} value={v.requirement_id ?? ""} onChange={text("requirement_id")}>
                  <option value="">Choose a requirement</option>
                  {requirements.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </NativeSelect>
              )}
            </Field>
          )}
        </div>
      </Section>

      <Section title="Schedule and venue">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Start date" required error={errors.start_date}>
            {(p) => <Input {...p} type="date" value={v.start_date} onChange={text("start_date")} />}
          </Field>
          <Field label="End date" required error={errors.end_date}>
            {(p) => <Input {...p} type="date" value={v.end_date} onChange={text("end_date")} />}
          </Field>
          <Field label="Start time" required error={errors.start_time}>
            {(p) => <Input {...p} type="time" value={v.start_time} onChange={text("start_time")} />}
          </Field>
          <Field label="End time" required error={errors.end_time}>
            {(p) => <Input {...p} type="time" value={v.end_time} onChange={text("end_time")} />}
          </Field>
          <Field className="sm:col-span-2" label="Venue" required error={errors.venue}>
            {(p) => <Input {...p} value={v.venue} onChange={text("venue")} maxLength={200} />}
          </Field>
          <Field label="Registration deadline" required error={errors.registration_deadline}>
            {(p) => <Input {...p} type="date" value={v.registration_deadline} onChange={text("registration_deadline")} />}
          </Field>
          <Field label="Training hours" required error={errors.training_hours}>
            {(p) => <Input {...p} type="number" inputMode="decimal" min={0.25} step={0.25} value={String(v.training_hours)} onChange={text("training_hours")} />}
          </Field>
        </div>
      </Section>

      <Section title="Seats, cost and certificate">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Maximum participants" required error={errors.max_participants} hint={course ? `${course.seats_taken} seats taken now` : undefined}>
            {(p) => <Input {...p} type="number" min={1} step={1} value={String(v.max_participants)} onChange={text("max_participants")} />}
          </Field>
          <Field label="Fee per participant (SGD)" required error={errors.fee} hint="0 for free training">
            {(p) => <Input {...p} type="number" inputMode="decimal" min={0} step="0.01" value={String(v.fee)} onChange={text("fee")} />}
          </Field>
          <Field label="Certificate valid for (months)" error={errors.certificate_validity_months} hint="Leave empty if it does not expire">
            {(p) => <Input {...p} type="number" min={1} max={120} step={1} value={String(v.certificate_validity_months ?? "")} onChange={text("certificate_validity_months")} />}
          </Field>
        </div>
      </Section>

      <Section title="Who can apply" description="Leave both lists empty to open the course to everyone.">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">Departments</span>
            <CheckboxList name="Target departments" options={departments.map((d) => ({ value: d.id, label: d.name }))} value={v.target_department_ids ?? []} onChange={(x) => set("target_department_ids", x)} emptyLabel="All departments" />
          </div>
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">Job roles</span>
            <CheckboxList name="Target job roles" options={jobRoles.map((d) => ({ value: d.id, label: d.name }))} value={v.target_job_role_ids ?? []} onChange={(x) => set("target_job_role_ids", x)} emptyLabel="All job roles" />
          </div>
        </div>
      </Section>

      <FormError message={formError} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={() => router.back()}>Cancel</Button>
        {course?.status !== "published" && (
          <Button type="button" variant="outline" disabled={pending} onClick={() => submit("draft")}>
            {pending && <Loader2 className="animate-spin" />} Save as draft
          </Button>
        )}
        <Button type="button" disabled={pending} onClick={() => submit("published")}>
          {pending && <Loader2 className="animate-spin" />} {course?.status === "published" ? "Save changes" : "Save and publish"}
        </Button>
      </div>
      {locked && <p className="text-right text-xs text-muted-foreground">Employees have applied, so this course cannot go back to draft.</p>}
    </form>
  );
}
