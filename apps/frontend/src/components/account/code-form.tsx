import { useState } from "react";
import { z } from "zod";
import { TextField } from "@/components/forms/text-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { useAppForm } from "@/lib/hooks/forms";
import type { EnterCodeVariables } from "@/lib/services/api/auth/auth.api";
import { appCodeSchema, recoveryCodeSchema } from "./code-schema";

type CodeFormProps = {
  /** Why the last code wasn't accepted, or null. */
  failure: string | null;
  onSubmit: (variables: EnterCodeVariables) => Promise<void>;
  onStartAgain: () => void;
};

/** The second step of signing in. */
export function CodeForm(props: CodeFormProps) {
  const [kind, setKind] = useState<EnterCodeVariables["kind"]>("app");

  return (
    <OneCodeForm
      // The other kind starts with an empty field, which takes the focus.
      key={kind}
      kind={kind}
      onSwitch={() => setKind(kind === "app" ? "recovery" : "app")}
      {...props}
    />
  );
}

type OneCodeFormProps = CodeFormProps & {
  kind: EnterCodeVariables["kind"];
  onSwitch: () => void;
};

function OneCodeForm({
  kind,
  failure,
  onSubmit,
  onStartAgain,
  onSwitch,
}: OneCodeFormProps) {
  const isApp = kind === "app";

  const schema = z.object({
    code: isApp ? appCodeSchema : recoveryCodeSchema,
  });

  const form = useAppForm({
    defaultValues: { code: "" },
    validators: { onSubmit: schema },
    onSubmit: ({ value }) => onSubmit({ kind, ...schema.parse(value) }),
  });

  const title = isApp ? "Enter a code" : "Enter a recovery code";

  return (
    <>
      <h1 className="text-3xl font-bold">{title}</h1>
      <form
        noValidate
        aria-label={title}
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <FieldGroup>
          <form.Field name="code">
            {(field) => (
              <TextField
                autoFocus
                id="code"
                inputMode={isApp ? "numeric" : undefined}
                autoComplete={isApp ? "one-time-code" : "off"}
                label={isApp ? "Code from your app" : "Recovery code"}
                hint={
                  isApp
                    ? "The 6 digits that your authenticator app shows for Laundy now."
                    : "One of the codes that you wrote down. Each works once."
                }
                value={field.state.value}
                errors={field.state.meta.errors}
                onBlur={field.handleBlur}
                onChange={field.handleChange}
              />
            )}
          </form.Field>

          {failure ? (
            <Alert variant="destructive">
              <AlertTitle>Couldn&apos;t sign in</AlertTitle>
              <AlertDescription>{failure}</AlertDescription>
            </Alert>
          ) : null}

          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <Button
                type="submit"
                size="lg"
                focusableWhenDisabled
                disabled={isSubmitting}
              >
                {isSubmitting ? "Signing in…" : "Sign in"}
              </Button>
            )}
          </form.Subscribe>
          <div className="flex flex-col items-start gap-3">
            <Button
              type="button"
              variant="link"
              size="inline"
              className="underline"
              onClick={onSwitch}
            >
              {isApp ? "Use a recovery code" : "Use a code from the app"}
            </Button>
            <Button
              type="button"
              variant="link"
              size="inline"
              className="underline"
              onClick={onStartAgain}
            >
              Start again
            </Button>
          </div>
        </FieldGroup>
      </form>
    </>
  );
}
