import { useState } from "react";
import { SignInForm } from "@/components/forms/sign-in-form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { t, textKey, type PlainText } from "@/lib/i18n";
import {
  getAuthErrorCode,
  getErrorStatus,
  isOutcomeUnknown,
} from "@/lib/services/api/api";
import {
  WrongCodeError,
  type EnterCodeVariables,
} from "@/lib/services/api/auth/auth.api";
import { useEnterCode, useSignIn } from "@/lib/services/api/auth/auth.queries";
import { CodeForm } from "./code-form";
import { WRONG_APP_CODE } from "./code-schema";

/** Why the password is asked, when that isn't clear by itself. */
type Notice = "idle" | "code expired" | null;

const NOTICES: Record<
  NonNullable<Notice>,
  { title: () => string; text: () => string }
> = {
  idle: {
    title: () => t("You were signed out"),
    text: () => t("Nobody used this computer for a while."),
  },
  "code expired": {
    title: () => t("Sign in again"),
    text: () =>
      t("The second step took too long, or too many codes were wrong."),
  },
};

type SignInProps = {
  /** Whether this page was opened because nobody used the computer. */
  wasIdle: boolean;
  onSignedIn: () => void;
};

/** Asks for the password and, from people who use one, a code. */
export function SignIn({ wasIdle, onSignedIn }: SignInProps) {
  const signIn = useSignIn();
  const enterCode = useEnterCode();
  const [needsCode, setNeedsCode] = useState(false);
  const [failure, setFailure] = useState<PlainText | null>(null);
  const [notice, setNotice] = useState<Notice>(wasIdle ? "idle" : null);
  const [hasStartedAgain, setHasStartedAgain] = useState(false);

  function startAgain(reason: Notice) {
    setNeedsCode(false);
    setFailure(null);
    setNotice(reason);
    setHasStartedAgain(true);
  }

  async function submitCode(variables: EnterCodeVariables) {
    setFailure(null);

    try {
      await enterCode.mutateAsync(variables);
      onSignedIn();
    } catch (error) {
      const message = toMessage(variables, error);

      if (message === null) {
        startAgain("code expired");
      } else {
        setFailure(message);
      }
    }
  }

  if (needsCode) {
    return (
      <CodeForm
        failure={failure && t(failure)}
        onSubmit={submitCode}
        onStartAgain={() => startAgain(null)}
      />
    );
  }

  return (
    <>
      <h1 className="text-3xl font-bold">{t("Sign in to Laundy")}</h1>
      {notice ? (
        <Alert role="status">
          <AlertTitle>{NOTICES[notice].title()}</AlertTitle>
          <AlertDescription>{NOTICES[notice].text()}</AlertDescription>
        </Alert>
      ) : null}
      <SignInForm
        // The code form is gone, and the keyboard focus with it.
        startsFocused={hasStartedAgain}
        onSubmit={async (values) => {
          const result = await signIn.mutateAsync(values);

          if (result.needsCode) {
            setNeedsCode(true);
          } else {
            onSignedIn();
          }
        }}
      />
    </>
  );
}

/** What to do about a refused code, or null if the password is needed again. */
function toMessage(
  { kind }: EnterCodeVariables,
  error: unknown,
): PlainText | null {
  if (error instanceof WrongCodeError) {
    return kind === "app"
      ? WRONG_APP_CODE
      : textKey("This recovery code isn't right, or it was used before.");
  }

  if (getAuthErrorCode(error) === "ACCOUNT_TEMPORARILY_LOCKED") {
    return textKey(
      "Too many wrong codes. Wait 15 minutes, then sign in again.",
    );
  }

  if (getErrorStatus(error) === 429) {
    return textKey("Too many attempts. Wait a moment, then try again.");
  }

  // If the code did count, sending it again asks for the password.
  return isOutcomeUnknown(error)
    ? textKey("Check the connection, then try again.")
    : null;
}
