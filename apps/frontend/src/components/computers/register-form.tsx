import { z } from "zod";
import { TextField } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { useAppForm } from "@/lib/hooks/forms";

const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give this computer a name")
    .max(60, "Use at most 60 characters"),
});

type RegisterFormProps = {
  /** Why nothing can be sent right now, or null. */
  blockedReason: string | null;
  blockedReasonId: string;
  onSubmit: (name: string) => Promise<void>;
};

/** For the browser in which it is opened. */
export function RegisterForm({
  blockedReason,
  blockedReasonId,
  onSubmit,
}: RegisterFormProps) {
  const form = useAppForm({
    defaultValues: { name: "" },
    validators: { onSubmit: registerSchema },
    onSubmit: ({ value }) => onSubmit(registerSchema.parse(value).name),
  });

  return (
    <form
      noValidate
      aria-label="Register this computer"
      onSubmit={(event) => {
        event.preventDefault();

        if (blockedReason === null) {
          void form.handleSubmit();
        }
      }}
    >
      <FieldGroup>
        <div className="flex flex-col gap-2">
          <h2 className="font-medium">Is this computer in the shop?</h2>
          <p className="text-sm">
            Only register a computer that stays there. On it, all staff can work
            with just their password. Never register your own computer or phone.
          </p>
        </div>
        <form.Field name="name">
          {(field) => (
            <TextField
              id="computer-name"
              label="Name"
              hint="So that you recognise it in the list, such as Counter."
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={field.handleChange}
            />
          )}
        </form.Field>
        <Button
          type="submit"
          className="self-start"
          focusableWhenDisabled
          disabled={blockedReason !== null}
          aria-describedby={blockedReasonId}
        >
          Register this computer
        </Button>
      </FieldGroup>
    </form>
  );
}
