import { useEffect, useRef, type ReactNode } from "react";
import { Loading } from "@/components/brand/loading";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { usePasswordLinkToken } from "@/lib/hooks/use-password-link-token";
import { t } from "@/lib/i18n";
import { getErrorStatus } from "@/lib/services/api/api";
import { useChoosePassword } from "@/lib/services/api/auth/auth.queries";
import { cn } from "@/lib/utils/cn";
import { SetPasswordForm } from "./set-password-form";

/** Where someone who got a link from the owner chooses their password. */
export function SetPassword() {
  const token = usePasswordLinkToken();

  if (token === undefined) {
    return <Loading>{t("Loading…")}</Loading>;
  }

  if (token === null) {
    return (
      <Alert>
        <AlertTitle>{t("Open your link again")}</AlertTitle>
        <AlertDescription>
          {t(
            "This page only works when it is opened with the whole link that you were given.",
          )}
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
      <Outcome title={t("Your password was saved")} variant="success">
        {t("From now on, sign in with your email address and this password.")}
      </Outcome>
    );
  }

  if (isLinkRefused) {
    return (
      <Outcome title={t("This link doesn't work any more")}>
        {t(
          "It works once, for 24 hours, and only until a newer link is made. If you have already chosen a password, sign in. Otherwise, ask the owner for a new link.",
        )}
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

type OutcomeProps = {
  title: string;
  variant?: "success";
  children: ReactNode;
};

/** Takes the place of the form, and so also the keyboard focus. */
function Outcome({ title, variant, children }: OutcomeProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => ref.current?.focus(), []);

  return (
    <Alert
      ref={ref}
      role="status"
      variant={variant}
      tabIndex={-1}
      className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        <p>{children}</p>
        <a
          href="/sign-in"
          data-slot="button"
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          {t("Sign in")}
        </a>
      </AlertDescription>
    </Alert>
  );
}
