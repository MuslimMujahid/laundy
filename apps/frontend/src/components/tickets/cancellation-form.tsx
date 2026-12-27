import { z } from "zod";
import { Choice } from "@/components/forms/choice";
import { FormFrame, type FormFrameProps } from "@/components/forms/form-frame";
import { METHOD_LABELS } from "@/components/payments/payment-labels";
import { useAppForm } from "@/lib/hooks/forms";
import {
  REFUND_METHODS,
  type Payment,
  type RefundMethod,
} from "@/lib/services/api/tickets/tickets.api";
import { formatRupiah } from "@/lib/utils/pricing";
import { ReasonField, reasonSchema } from "./reason-field";

type CancellationValues = {
  reason: string;
  refundMethod: RefundMethod | null;
};

const defaultValues: CancellationValues = { reason: "", refundMethod: null };

const REFUND_OPTIONS = REFUND_METHODS.map((value) => ({
  value,
  label: METHOD_LABELS[value],
}));

const createCancellationSchema = (payment: Payment | null) =>
  z.object({
    reason: reasonSchema("Enter why the order is being cancelled"),
    refundMethod: z
      .enum(REFUND_METHODS)
      .nullable()
      .refine((method) => !payment || method !== null, {
        message: "Give the money back first, then choose how",
      }),
  });

type CancellationFormProps = FormFrameProps & {
  reference: string;
  /** As it is now. A colleague may take the money while this is open. */
  payment: Payment | null;
  onSubmit: (values: {
    reason: string;
    refundMethod?: RefundMethod;
  }) => Promise<void>;
};

export function CancellationForm({
  reference,
  payment,
  onSubmit,
  ...frame
}: CancellationFormProps) {
  const schema = createCancellationSchema(payment);

  const form = useAppForm({
    defaultValues,
    validators: { onSubmit: schema },
    onSubmit: ({ value }) => {
      const { reason, refundMethod } = schema.parse(value);

      return onSubmit({ reason, refundMethod: refundMethod ?? undefined });
    },
  });

  return (
    <FormFrame
      title="Cancel the whole order?"
      description={
        payment
          ? `This can't be undone. Give the laundry and all of the ${formatRupiah(payment.amountIdr)} back to the customer. If they still want something washed, make a new ticket.`
          : "This can't be undone. Laundy stops tracking the laundry, so give it back to the customer yourself."
      }
      submitLabel={`Yes, cancel ${reference}`}
      submitVariant="destructive"
      cancelLabel="Go back"
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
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
      {payment ? (
        <form.Field name="refundMethod">
          {(field) => (
            <Choice
              name="cancellation-refund"
              legend={`How did you give the ${formatRupiah(payment.amountIdr)} back?`}
              hint="The owner sees this with the payments of the day."
              value={field.state.value}
              options={REFUND_OPTIONS}
              errors={field.state.meta.errors}
              onChange={field.handleChange}
            />
          )}
        </form.Field>
      ) : null}
    </FormFrame>
  );
}
