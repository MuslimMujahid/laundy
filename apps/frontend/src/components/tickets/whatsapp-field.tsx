import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
} from "@/components/ui/field";
import { t } from "@/lib/i18n";

type WhatsappFieldProps = {
  id: string;
  isChecked: boolean;
  onBlur: () => void;
  onChange: (isChecked: boolean) => void;
};

/** Whether the customer agreed to messages about this order. */
export function WhatsappField({
  id,
  isChecked,
  onBlur,
  onChange,
}: WhatsappFieldProps) {
  const hintId = `${id}-hint`;

  return (
    <Field orientation="horizontal">
      <Checkbox
        id={id}
        checked={isChecked}
        aria-describedby={hintId}
        onBlur={onBlur}
        onCheckedChange={onChange}
      />
      <FieldContent>
        <FieldLabel htmlFor={id}>{t("Send WhatsApp messages")}</FieldLabel>
        <FieldDescription id={hintId}>
          {t(
            "Ask the customer first. They get one now, one when they have paid, and one when everything is ready.",
          )}
        </FieldDescription>
      </FieldContent>
    </Field>
  );
}
