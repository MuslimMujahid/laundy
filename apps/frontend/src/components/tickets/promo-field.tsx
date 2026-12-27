import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { describedBy, type FieldProps } from "@/components/forms/field-props";
import { t } from "@/lib/i18n";
import type { Promo } from "@/lib/services/api/promos/promos.api";
import { formatRupiah } from "@/lib/utils/pricing";
import {
  describeTerms,
  previewDiscount,
  whyNoDiscount,
} from "@/lib/utils/promo";
import type { PricedLine } from "./priced-order";

const NONE = "";

type PromoFieldProps = Omit<FieldProps, "onBlur"> & {
  promos: Promo[];
  /** The order so far. */
  lines: PricedLine[];
};

/** Whether one of the owner's promos goes on this order. */
export function PromoField({
  id,
  value,
  errors,
  promos,
  lines,
  onChange,
}: PromoFieldProps) {
  const hasError = errors.length > 0;
  const legendId = `${id}-legend`;
  const errorId = `${id}-error`;
  const isChosen = promos.some((promo) => promo.id === value);

  return (
    <FieldSet className="gap-3">
      <FieldLegend id={legendId}>{t("Promo")}</FieldLegend>
      <RadioGroup
        aria-labelledby={legendId}
        aria-invalid={hasError}
        aria-describedby={describedBy(hasError && errorId)}
        className="gap-4"
        value={isChosen ? value : NONE}
        onValueChange={(chosen) => onChange(chosen as string)}
      >
        <Field orientation="horizontal">
          <RadioGroupItem id={`${id}-none`} value={NONE} />
          <FieldLabel htmlFor={`${id}-none`}>{t("No promo")}</FieldLabel>
        </Field>
        {promos.map((promo) => {
          const reason = whyNoDiscount(promo, lines);
          const optionId = `${id}-${promo.id}`;

          return (
            <Field key={promo.id} orientation="horizontal">
              <RadioGroupItem
                id={optionId}
                value={promo.id}
                // A chosen one stays, so that staff see why it stopped fitting.
                disabled={reason !== null && promo.id !== value}
                aria-describedby={`${optionId}-terms`}
              />
              <FieldContent>
                <FieldLabel htmlFor={optionId}>{promo.name}</FieldLabel>
                <FieldDescription id={`${optionId}-terms`}>
                  {describeTerms(promo)}
                  {reason === null ? null : `. ${reason}`}
                </FieldDescription>
              </FieldContent>
              {reason === null ? (
                <span className="font-semibold whitespace-nowrap tabular-nums">
                  {formatRupiah(-previewDiscount(promo, lines))}
                </span>
              ) : null}
            </Field>
          );
        })}
      </RadioGroup>
      <FieldError id={errorId} errors={errors} />
    </FieldSet>
  );
}
