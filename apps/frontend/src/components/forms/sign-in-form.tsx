import { useState } from "react";
import { z } from "zod";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAppForm } from "@/lib/hooks/forms";
import { getErrorStatus } from "@/lib/services/api/api";

export const signInSchema = z.object({
  email: z.email("Enter an email address"),
  password: z.string().min(1, "Enter your password"),
});

export type SignInInput = z.infer<typeof signInSchema>;

type SignInFormProps = {
  startsFocused?: boolean;
  onSubmit: (values: SignInInput) => Promise<unknown>;
};

const defaultValues: SignInInput = { email: "", password: "" };

const FIELDS = [
  {
    name: "email",
    label: "Email",
    type: "email",
    autoComplete: "username",
  },
  {
    name: "password",
    label: "Password",
    type: "password",
    autoComplete: "current-password",
  },
] as const;

function toMessage(error: unknown): string {
  switch (getErrorStatus(error)) {
    case 401:
      return "The email or password is incorrect.";
    case 429:
      return "Too many attempts. Wait a moment, then try again.";
    default:
      return "Check the connection, then try again.";
  }
}

export function SignInForm({
  startsFocused = false,
  onSubmit,
}: SignInFormProps) {
  const [submitError, setSubmitError] = useState<string | null>(null);

  const form = useAppForm({
    defaultValues,
    validators: { onSubmit: signInSchema },
    onSubmit: async ({ value }) => {
      setSubmitError(null);

      try {
        await onSubmit(value);
      } catch (error) {
        setSubmitError(toMessage(error));
      }
    },
  });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup>
        {FIELDS.map(({ name, label, type, autoComplete }) => (
          <form.Field key={name} name={name}>
            {(field) => {
              const errorId = `${name}-error`;
              const { errors } = field.state.meta;
              const hasError = errors.length > 0;

              return (
                <Field data-invalid={hasError}>
                  <FieldLabel htmlFor={name}>{label}</FieldLabel>
                  <Input
                    id={name}
                    name={name}
                    type={type}
                    autoComplete={autoComplete}
                    autoFocus={startsFocused && name === "email"}
                    value={field.state.value}
                    aria-invalid={hasError}
                    aria-describedby={hasError ? errorId : undefined}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <FieldError id={errorId} errors={errors} />
                </Field>
              );
            }}
          </form.Field>
        ))}

        {submitError ? (
          <Alert variant="destructive">
            <AlertTitle>Couldn&apos;t sign in</AlertTitle>
            <AlertDescription>{submitError}</AlertDescription>
          </Alert>
        ) : null}

        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <Button type="submit" size="lg" disabled={isSubmitting}>
              {isSubmitting ? "Signing in…" : "Sign in"}
            </Button>
          )}
        </form.Subscribe>
      </FieldGroup>
    </form>
  );
}
