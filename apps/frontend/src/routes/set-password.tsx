import { createFileRoute } from "@tanstack/react-router";
import { SetPassword } from "@/components/account/set-password";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/set-password")({
  head: () => ({ meta: [{ title: "Choose a password · Laundy" }] }),
  component: SetPasswordPage,
});

function SetPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            <h1 className="text-2xl">Choose a password</h1>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <SetPassword />
        </CardContent>
      </Card>
    </main>
  );
}
