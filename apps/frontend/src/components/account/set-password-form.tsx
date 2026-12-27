import { z } from "zod";
import { TextField } from "@/components/forms/text-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { useAppForm } from "@/lib/hooks/forms";
import { t, textKey } from "@/lib/i18n";

const setPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, textKey("Use at least 8 characters"))
      .max(128, textKey("Use at most 128 characters")),
    repeated: z.string(),
  })
  .refine(({ password, repeated }) => password === repeated, {
    path: ["repeated"],
    message: textKey("This isn't the same password"),
    // Otherwise it only shows once the password itself is long enough.
    when: () => true,
  });

type SetPasswordFormProps = {
  /** Whether nobody can tell what became of the last attempt. */
  hasFailed: boolean;
  onSubmit: (password: string) => Promise<void>;
};

export function SetPasswordForm({ hasFailed, onSubmit }: SetPasswordFormProps) {
  const form = useAppForm({
    defaultValues: { password: "", repeated: "" },
    validators: { onSubmit: setPasswordSchema },
    onSubmit: ({ value }) => onSubmit(value.password),
  });

  return (
    <form
      noValidate
      aria-label={t("Choose a password")}
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup>
        <form.Field name="password">
          {(field) => (
            <TextField
              id="password"
              type="password"
              autoComplete="new-password"
              label={t("New password")}
              hint={t(
                "At least 8 characters. Only you should know it, because what you do is recorded in your name.",
              )}
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={field.handleChange}
            />
          )}
        </form.Field>
        <form.Field name="repeated">
          {(field) => (
            <TextField
              id="repeated"
              type="password"
              autoComplete="new-password"
              label={t("The same password again")}
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={field.handleChange}
            />
          )}
        </form.Field>

        {hasFailed ? (
          <Alert variant="destructive">
            <AlertTitle>
              {t("It isn't clear whether this was saved")}
            </AlertTitle>
            <AlertDescription>
              {t(
                "Check the connection, then save again with the same password.",
              )}
            </AlertDescription>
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
              {isSubmitting ? t("Saving…") : t("Save password")}
            </Button>
          )}
        </form.Subscribe>
      </FieldGroup>
    </form>
  );
}
