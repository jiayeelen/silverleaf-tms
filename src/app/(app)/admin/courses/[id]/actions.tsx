"use client";
import Link from "next/link";
import { Ban, Eye, Undo2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { cancelCourse, setCourseStatus } from "@/app/actions/courses";
import type { Course } from "@/lib/types";

export function CourseActions({ course, hasApplications, notified, started }: { course: Course; hasApplications: boolean; notified: number; started: boolean }) {
  if (course.status === "cancelled") return <Button variant="outline" render={<Link href={`/courses/${course.id}`} />}><Eye /> View in catalogue</Button>;
  return (
    <>
      <Button variant="outline" render={<Link href={`/courses/${course.id}`} />}><Eye /> View in catalogue</Button>
      {course.status === "draft" ? (
        <ConfirmDialog
          title="Publish this course?"
          description="Employees who match the target groups will see it in the catalogue and can apply."
          confirmLabel="Publish"
          onConfirm={() => setCourseStatus(course.id, "published")}
          trigger={(open) => <Button onClick={open}><Upload /> Publish</Button>}
        />
      ) : (
        !hasApplications && (
          <ConfirmDialog
            title="Move back to draft?"
            description="The course is hidden from the catalogue until you publish it again."
            confirmLabel="Move to draft"
            onConfirm={() => setCourseStatus(course.id, "draft")}
            trigger={(open) => <Button variant="outline" onClick={open}><Undo2 /> Move to draft</Button>}
          />
        )
      )}
      {!started && (
        <ConfirmDialog
          destructive
          title="Cancel this course?"
          description={`All pending, approved and waitlisted applications are withdrawn and ${notified} ${notified === 1 ? "person is" : "people are"} notified. This cannot be undone.`}
          confirmLabel="Cancel course"
          reason={{ label: "Reason for cancelling", required: true, minLength: 5, placeholder: "Shown to everyone affected" }}
          onConfirm={({ reason }) => cancelCourse(course.id, reason)}
          trigger={(open) => <Button variant="destructive" onClick={open}><Ban /> Cancel course</Button>}
        />
      )}
    </>
  );
}
