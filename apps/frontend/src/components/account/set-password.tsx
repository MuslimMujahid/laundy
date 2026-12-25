import { useEffect, useRef, type ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { usePasswordLinkToken } from "@/lib/hooks/use-password-link-token";
import { getErrorStatus } from "@/lib/services/api/api";
import { useChoosePassword } from "@/lib/services/api/auth/auth.queries";
import { SetPasswordForm } from "./set-password-form";

/** Where someone who got a link from the owner chooses their password. */
export function SetPassword() {
  const token = usePasswordLinkToken();

  if (token === undefined) {
    return <p aria-busy="true">Loading…</p>;
  }

  if (token === null) {
    return (
      <Alert>
        <AlertTitle>Open your link again</AlertTitle>
        <AlertDescription>
          This page only works when it is opened with the whole link that you
          were given.
        </AlertDescription>
      </Alert>
    );
  }

  // Another link starts from the beginning.
  return <ChoosePassword key={token} token={token} />;
}

function ChoosePassword({ token }: { token: string }) {
  const choosePassword = useChoosePassword();
  // The length was checked before sending, so this is about the link.
  const isLinkRefused = getErrorStatus(choosePassword.error) === 400;

  if (choosePassword.isSuccess) {
    return (
      <Outcome title="Your password was saved">
        From now on, sign in with your email address and this password.{" "}
        <a href="/sign-in">Sign in</a>
      </Outcome>
    );
  }

  if (isLinkRefused) {
    return (
      <Outcome title="This link doesn't work any more">
        It works once, for 24 hours, and only until a newer link is made. If you
        have already chosen a password, <a href="/sign-in">sign in</a>.
        Otherwise, ask the owner for a new link.
      </Outcome>
    );
  }

  return (
    <SetPasswordForm
      hasFailed={choosePassword.isError}
      onSubmit={async (newPassword) => {
        // The state above shows what became of it.
        await choosePassword
          .mutateAsync({ token, newPassword })
          .catch(() => {});
      }}
    />
  );
}

/** Takes the place of the form, and so also the keyboard focus. */
function Outcome({ title, children }: { title: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => ref.current?.focus(), []);

  return (
    <Alert
      ref={ref}
      role="status"
      tabIndex={-1}
      className="outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
    >
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
