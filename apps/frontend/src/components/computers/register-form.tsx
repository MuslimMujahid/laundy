import { z } from "zod";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { useAppForm } from "@/lib/hooks/forms";
import { t, textKey } from "@/lib/i18n";

const BLOCKED_REASON_ID = "register-blocked-reason";

const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, textKey("Give this computer a name"))
    .max(60, textKey("Use at most 60 characters")),
});

type RegisterFormProps = {
  /** Why nothing can be sent right now, or null. */
  blockedReason: string | null;
  onSubmit: (name: string) => Promise<void>;
};

/** For the browser in which it is opened. */
export function RegisterForm({ blockedReason, onSubmit }: RegisterFormProps) {
  const form = useAppForm({
    defaultValues: { name: "" },
    validators: { onSubmit: registerSchema },
    onSubmit: ({ value }) => onSubmit(registerSchema.parse(value).name),
  });

  return (
    <form
      noValidate
      aria-label={t("Register this computer")}
      onSubmit={(event) => {
        event.preventDefault();

        if (blockedReason === null) {
          void form.handleSubmit();
        }
      }}
    >
      <FieldGroup>
        <div className="flex flex-col gap-4">
          <h2 className="text-2xl font-bold">
            {t("Is this computer in the shop?")}
          </h2>
          <p>
            {t(
              "Only register a computer that stays there. On it, all staff can work with just their password. Never register your own computer or phone.",
            )}
          </p>
        </div>
        <div className="sm:max-w-100">
          <form.Field name="name">
            {(field) => (
              <TextField
                id="computer-name"
                label={t("Name")}
                hint={t(
                  "So that you recognise it in the list, such as Counter.",
                )}
                value={field.state.value}
                errors={field.state.meta.errors}
                onBlur={field.handleBlur}
                onChange={field.handleChange}
              />
            )}
          </form.Field>
        </div>
        <Button
          type="submit"
          className="sm:self-start"
          focusableWhenDisabled
          disabled={blockedReason !== null}
          aria-describedby={BLOCKED_REASON_ID}
        >
          {t("Register this computer")}
        </Button>
        <p
          id={BLOCKED_REASON_ID}
          role="status"
          className="text-muted-foreground empty:absolute"
        >
          {blockedReason}
        </p>
      </FieldGroup>
    </form>
  );
}
