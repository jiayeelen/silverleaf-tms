import { Button } from "@/components/ui/button";

export const metadata = { title: "Account not linked" };

export default function NoAccessPage() {
  return (
    <div className="max-w-md text-center">
      <h1 className="text-xl font-semibold">Your sign-in isn&apos;t linked to an employee record</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Either HR has not finished setting up your account, or it has been deactivated. Contact HR to restore access.
      </p>
      <form method="post" action="/api/auth/sign-out" className="mt-6">
        <Button type="submit" variant="outline">Sign out</Button>
      </form>
    </div>
  );
}
