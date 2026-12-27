import { z } from "zod";
import { FormFrame, type FormFrameProps } from "@/components/forms/form-frame";
import { TextField } from "@/components/forms/text-field";
import { useAppForm } from "@/lib/hooks/forms";
import { t, textKey } from "@/lib/i18n";
import { ReasonField, reasonSchema } from "./reason-field";

export type TripResultValues =
  | { result: "delivered"; receivedBy: string }
  | { result: "brought_back"; reason: string };

type ResultFormProps = FormFrameProps & {
  onSubmit: (values: TripResultValues) => Promise<void>;
};

const deliveredSchema = z.object({
  receivedBy: z
    .string()
    .trim()
    .min(1, textKey("Enter who received it"))
    .max(60, textKey("Use at most 60 characters")),
});

/** The end of an order: the customer has it. */
export function DeliveredForm({ onSubmit, ...frame }: ResultFormProps) {
  const form = useAppForm({
    defaultValues: { receivedBy: "" },
    validators: { onSubmit: deliveredSchema },
    onSubmit: ({ value }) =>
      onSubmit({
        result: "delivered",
        receivedBy: deliveredSchema.parse(value).receivedBy,
      }),
  });

  return (
    <FormFrame
      title={t("Who received the laundry?")}
      description={t("This closes the order. It can't be undone.")}
      submitLabel={t("Record as delivered")}
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
      <form.Field name="receivedBy">
        {(field) => (
          <TextField
            id="received-by"
            label={t("Name of the person")}
            hint={t("Ask the courier. It can be someone else at the address.")}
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

const broughtBackSchema = z.object({
  reason: reasonSchema(textKey("Enter why it was brought back")),
});

/** The laundry is in the shop again, and can leave once more. */
export function BroughtBackForm({ onSubmit, ...frame }: ResultFormProps) {
  const form = useAppForm({
    defaultValues: { reason: "" },
    validators: { onSubmit: broughtBackSchema },
    onSubmit: ({ value }) =>
      onSubmit({
        result: "brought_back",
        reason: broughtBackSchema.parse(value).reason,
      }),
  });

  return (
    <FormFrame
      title={t("The laundry is back in the shop")}
      description={t(
        "Record this once the bag is here. Then call the customer about a new time.",
      )}
      submitLabel={t("Record as brought back")}
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
      <form.Field name="reason">
        {(field) => (
          <ReasonField
            id="brought-back-reason"
            label={t("Why was it brought back?")}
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
