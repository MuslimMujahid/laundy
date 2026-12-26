import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { SignIn } from "@/components/account/sign-in";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/sign-in")({
  head: () => ({ meta: [{ title: "Sign in · Laundy" }] }),
  validateSearch: z.object({
    /** Why someone was sent here, if they didn't ask to leave. */
    reason: z.literal("idle").optional().catch(undefined),
  }),
  component: SignInPage,
});

function SignInPage() {
  const { reason } = Route.useSearch();

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            <h1 className="text-2xl">Sign in to Laundy</h1>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <SignIn
            wasIdle={reason === "idle"}
            // A full page load, so nothing from an earlier user stays in memory.
            onSignedIn={() => window.location.replace("/")}
          />
        </CardContent>
      </Card>
    </main>
  );
}
