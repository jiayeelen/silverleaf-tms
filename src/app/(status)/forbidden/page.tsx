import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata = { title: "No permission" };

export default function ForbiddenPage() {
  return (
    <div className="max-w-md text-center">
      <h1 className="text-xl font-semibold">You don&apos;t have access to that page</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        It is for a role you don&apos;t have, such as HR administrator or head of department. If you need access, ask HR to update your role.
      </p>
      <Button className="mt-6" render={<Link href="/dashboard" />}>Go to your dashboard</Button>
    </div>
  );
}
