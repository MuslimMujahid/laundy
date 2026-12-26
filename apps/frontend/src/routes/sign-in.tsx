import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { SignIn } from "@/components/account/sign-in";
import { FrontDoor } from "@/components/brand/front-door";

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
    <FrontDoor>
      <SignIn
        wasIdle={reason === "idle"}
        // A full page load, so nothing from an earlier user stays in memory.
        onSignedIn={() => window.location.replace("/")}
      />
    </FrontDoor>
  );
}
