import { z } from "zod";
import { FormFrame, type FormFrameProps } from "@/components/forms/form-frame";
import { ReasonField, reasonSchema } from "@/components/tickets/reason-field";
import { useAppForm } from "@/lib/hooks/forms";
import { t, textKey } from "@/lib/i18n";
import type { PickupState } from "@/lib/services/api/pickups/pickups.api";

const schema = z.object({
  reason: reasonSchema(textKey("Enter why nothing is fetched")),
});

type CancelFormProps = FormFrameProps & {
  reference: string;
  state: PickupState;
  onSubmit: (values: { reason: string }) => Promise<void>;
};

export function CancelForm({
  reference,
  state,
  onSubmit,
  ...frame
}: CancelFormProps) {
  const form = useAppForm({
    defaultValues: { reason: "" },
    validators: { onSubmit: schema },
    onSubmit: ({ value }) => onSubmit(schema.parse(value)),
  });

  return (
    <FormFrame
      title={t("Cancel {reference}?", { reference })}
      description={
        state === "at_shop"
          ? t(
              "This can't be undone. The bag is at the shop, so bring it back to the customer.",
            )
          : t("This can't be undone. Nobody goes to the customer any more.")
      }
      submitLabel={t("Yes, cancel {reference}", { reference })}
      submitVariant="destructive"
      cancelLabel={t("Go back")}
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
      <form.Field name="reason">
        {(field) => (
          <ReasonField
            id="pickup-reason"
            label={t("Why is it being cancelled?")}
            hint={t("Your colleagues can read this.")}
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
