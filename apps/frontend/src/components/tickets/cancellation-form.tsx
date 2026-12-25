import { z } from "zod";
import { useAppForm } from "@/lib/hooks/forms";
import { FormFrame, type FormFrameProps } from "@/components/forms/form-frame";
import { ReasonField, reasonSchema } from "./reason-field";

const cancellationSchema = z.object({
  reason: reasonSchema("Enter why the order is being cancelled"),
});

type CancellationFormProps = FormFrameProps & {
  reference: string;
  onSubmit: (values: { reason: string }) => Promise<void>;
};

export function CancellationForm({
  reference,
  onSubmit,
  ...frame
}: CancellationFormProps) {
  const form = useAppForm({
    defaultValues: { reason: "" },
    validators: { onSubmit: cancellationSchema },
    onSubmit: ({ value }) => onSubmit(cancellationSchema.parse(value)),
  });

  return (
    <FormFrame
      label="Cancel this order"
      submitLabel={`Yes, cancel ${reference}`}
      cancelLabel="Go back"
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
      <div>
        <p className="font-medium">Cancel the whole order?</p>
        <p>
          This can&apos;t be undone. Laundy stops tracking the laundry, so give
          it back to the customer yourself.
        </p>
      </div>
      <form.Field name="reason">
        {(field) => (
          <ReasonField
            id="cancellation-reason"
            label="Why is the order being cancelled?"
            autoFocus
            value={field.state.value}
            errors={field.state.meta.errors}
            onBlur={field.handleBlur}
            onChange={field.handleChange}
          />
        )}
      </form.Field>
    </FormFrame>
  );
}
