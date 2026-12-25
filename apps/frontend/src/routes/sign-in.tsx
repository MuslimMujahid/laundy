import { createFileRoute } from "@tanstack/react-router";
import { SignInForm } from "@/components/forms/sign-in-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useSignIn } from "@/lib/services/api/auth/auth.queries";

export const Route = createFileRoute("/sign-in")({
  head: () => ({ meta: [{ title: "Sign in · Laundy" }] }),
  component: SignInPage,
});

function SignInPage() {
  const signIn = useSignIn();

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            <h1 className="text-2xl">Sign in to Laundy</h1>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <SignInForm
            onSubmit={async (values) => {
              await signIn.mutateAsync(values);
              // A full page load, so nothing from an earlier user stays in memory.
              window.location.replace("/");
            }}
          />
        </CardContent>
      </Card>
    </main>
  );
}
