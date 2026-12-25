import { z } from "zod";
import { Button } from "@/components/ui/button";
import { useAppForm } from "@/lib/hooks/forms";
import { ReasonField, reasonSchema } from "./reason-field";

const reopenSchema = z.object({
  reason: reasonSchema("Enter why this is being reopened"),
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
        {(field) => (
          <ReasonField
            id={`reason-${lineId}`}
            label={`Why is ${label} being reopened?`}
            autoFocus
            value={field.state.value}
            errors={field.state.meta.errors}
            onBlur={field.handleBlur}
            onChange={field.handleChange}
          />
        )}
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
