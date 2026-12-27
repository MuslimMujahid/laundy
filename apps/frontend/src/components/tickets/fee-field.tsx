import { Choice } from "@/components/forms/choice";
import type { FieldProps } from "@/components/forms/field-props";
import { t } from "@/lib/i18n";
import type { DeliveryFee } from "@/lib/services/api/delivery/delivery.api";
import { formatRupiah } from "@/lib/utils/pricing";
import type { Travel } from "./priced-order";

const LEGENDS: Record<Travel, () => string> = {
  delivery: () => t("Delivery fee"),
  pickup: () => t("Pickup fee"),
  both: () => t("Fee for the pickup and the delivery"),
};

type FeeFieldProps = Omit<FieldProps, "onBlur"> & {
  /** What the fee is for. */
  travel: Travel;
  fees: DeliveryFee[];
};

/** What the travel costs. Nothing to choose if there is only one fee. */
export function FeeField({
  id,
  travel,
  fees,
  value,
  errors,
  onChange,
}: FeeFieldProps) {
  return fees.length > 1 ? (
    <Choice
      name={id}
      legend={LEGENDS[travel]()}
      value={value || null}
      options={fees.map(({ id: feeId, name, amountIdr }) => ({
        value: feeId,
        label: `${name}, ${formatRupiah(amountIdr)}`,
      }))}
      errors={errors}
      onChange={onChange}
    />
  ) : null;
}
