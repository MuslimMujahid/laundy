import { describedBy, type FieldProps } from "@/components/forms/field-props";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n";
import type { ServiceUnit } from "@/lib/services/api/shop/shop.api";
import { cn } from "@/lib/utils/cn";
import {
  formatRupiah,
  nameUnit,
  parseQuantity,
  previewAmount,
} from "@/lib/utils/pricing";

type QuantityFieldProps = FieldProps & {
  label: string;
  unit: ServiceUnit;
  /** What one unit costs. */
  rateIdr: number;
  /** The error of a whole group of these fields, if there is one. */
  groupErrorId?: string;
};

/** How much of one service was ordered, and what that costs. */
export function QuantityField({
  id,
  label,
  unit,
  rateIdr,
  value,
  errors,
  groupErrorId,
  onBlur,
  onChange,
}: QuantityFieldProps) {
  const hasError = errors.length > 0;
  const rateId = `${id}-rate`;
  const errorId = `${id}-error`;
  const quantity = parseQuantity(value, unit);

  const amountIdr =
    quantity === null
      ? 0
      : previewAmount(quantity, { unit, amountIdr: rateIdr });

  return (
    <Field
      data-invalid={hasError}
      className="gap-2 border-b py-3.5 last-of-type:border-b-0"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_6rem_minmax(4rem,auto)] items-center gap-3 @xs/field-group:grid-cols-[minmax(0,1fr)_7.25rem_minmax(5rem,auto)] @lg/field-group:grid-cols-[minmax(0,1fr)_8.5rem_7.5rem] @lg/field-group:gap-4">
        <div>
          <FieldLabel
            htmlFor={id}
            className="font-semibold @lg/field-group:text-lg"
          >
            <span>
              {label}
              <span className="sr-only">
                {" "}
                ({unit === "kg" ? "kg" : t("pieces")})
              </span>
            </span>
          </FieldLabel>
          <FieldDescription id={rateId}>
            {formatRupiah(rateIdr)}/{nameUnit(unit)}
          </FieldDescription>
        </div>
        <div className="relative">
          <Input
            id={id}
            className={cn(
              "font-semibold placeholder:font-semibold",
              unit === "kg" ? "pr-11" : "pr-16",
            )}
            placeholder="0"
            inputMode={unit === "kg" ? "decimal" : "numeric"}
            autoComplete="off"
            value={value}
            aria-invalid={hasError || groupErrorId !== undefined}
            aria-describedby={describedBy(
              rateId,
              hasError && errorId,
              groupErrorId ?? false,
            )}
            onBlur={onBlur}
            onChange={(event) => onChange(event.target.value)}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-muted-foreground"
          >
            {nameUnit(unit)}
          </span>
        </div>
        <span
          className={cn(
            "text-right font-semibold tabular-nums @lg/field-group:text-lg",
            amountIdr === 0 && "text-muted-foreground",
          )}
        >
          {formatRupiah(amountIdr)}
        </span>
      </div>
      <FieldError id={errorId} errors={errors} />
    </Field>
  );
}
