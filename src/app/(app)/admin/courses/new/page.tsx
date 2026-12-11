import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { CourseForm } from "../course-form";
import { courseFormOptions } from "../options";

export const metadata: Metadata = { title: "New course" };

export default async function NewCoursePage() {
  await requireViewer("hr");
  const opts = await courseFormOptions();
  return (
    <>
      <PageHeader title="New course" description="Save as a draft to finish later, or publish so employees can apply." />
      <CourseForm course={null} locked={false} {...opts} />
    </>
  );
}
