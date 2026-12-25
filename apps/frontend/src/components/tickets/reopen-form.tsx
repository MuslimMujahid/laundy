import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAppForm } from "@/lib/hooks/forms";

const reopenSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, "Enter why this is being reopened")
    .max(200, "Use at most 200 characters"),
});

type ReopenFormProps = {
  lineId: string;
  label: string;
  isBlocked: boolean;
  onSubmit: (reason: string) => Promise<void>;
  onCancel: () => void;
};

export function ReopenForm({
  lineId,
  label,
  isBlocked,
  onSubmit,
  onCancel,
}: ReopenFormProps) {
  const inputId = `reason-${lineId}`;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;

  const form = useAppForm({
    defaultValues: { reason: "" },
    validators: { onSubmit: reopenSchema },
    onSubmit: async ({ value }) => {
      // A disabled button doesn't stop every way of submitting a form.
      if (!isBlocked) {
        await onSubmit(reopenSchema.parse(value).reason);
      }
    },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name="reason">
        {(field) => {
          const { errors } = field.state.meta;
          const hasError = errors.length > 0;

          return (
            <Field data-invalid={hasError}>
              <FieldLabel htmlFor={inputId}>
                Why is {label} being reopened?
              </FieldLabel>
              <Input
                id={inputId}
                autoFocus
                data-next-focus
                autoComplete="off"
                value={field.state.value}
                aria-invalid={hasError}
                aria-describedby={hasError ? `${hintId} ${errorId}` : hintId}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
              <FieldDescription id={hintId}>
                Everyone who opens this ticket can read this. Leave out customer
                details.
              </FieldDescription>
              <FieldError id={errorId} errors={errors} />
            </Field>
          );
        }}
      </form.Field>
      <div className="flex gap-2">
        <Button
          type="submit"
          size="sm"
          focusableWhenDisabled
          disabled={isBlocked}
        >
          Reopen {label}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
