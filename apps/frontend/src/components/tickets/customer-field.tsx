import { Autocomplete } from "@base-ui/react/autocomplete";
import { useState } from "react";
import { describedBy, type FieldProps } from "@/components/forms/field-props";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useCustomerSearch } from "@/lib/hooks/use-customer-search";
import { t } from "@/lib/i18n";
import type { Customer } from "@/lib/services/api/customers/customers.api";
import { describeDayAndTime } from "@/lib/utils/shop-time";

type CustomerFieldProps = FieldProps & {
  label: string;
  /** Which part of a customer goes in this field. */
  part: "name" | "phone";
  membershipId: string;
  timeZone: string;
  now: number;
  /** Fills in everything that is known about the customer. */
  onChoose: (customer: Customer) => void;
};

/**
 * A customer's name or number. Lists customers who have been here before, but
 * only fills one in when staff choose it.
 */
export function CustomerField({
  id,
  label,
  part,
  membershipId,
  timeZone,
  now,
  value,
  errors,
  onBlur,
  onChange,
  onChoose,
}: CustomerFieldProps) {
  // What staff typed here, but not what a chosen customer filled in.
  const [typed, setTyped] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  const { customers, hasFailed } = useCustomerSearch(membershipId, typed, part);

  const hasError = errors.length > 0;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  return (
    <Field data-invalid={hasError}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Autocomplete.Root
        items={customers}
        // The server has already done it.
        filter={null}
        itemToStringValue={(customer: Customer) => customer[part] ?? ""}
        value={value}
        open={isOpen && customers.length > 0}
        onOpenChange={setIsOpen}
        onValueChange={(text, { reason }) => {
          // A chosen customer arrives through `onChoose`. And Escape would empty
          // the field once no list is open.
          if (reason !== "item-press" && reason !== "escape-key") {
            setTyped(text);
            setIsOpen(true);
            onChange(text);
          }
        }}
      >
        <Autocomplete.Input
          render={<Input />}
          id={id}
          type={part === "phone" ? "tel" : "text"}
          autoComplete="off"
          aria-invalid={hasError}
          aria-describedby={describedBy(
            hasFailed && hintId,
            hasError && errorId,
          )}
          onBlur={onBlur}
        />
        <Autocomplete.Portal>
          <Autocomplete.Positioner
            align="start"
            sideOffset={6}
            className="z-30"
          >
            <Autocomplete.Popup className="max-h-(--available-height) w-(--anchor-width) max-w-(--available-width) overflow-y-auto rounded-lg border-[1.5px] border-input bg-popover py-2 text-popover-foreground shadow-lg">
              <p
                aria-hidden="true"
                className="px-4 pb-1 text-sm text-muted-foreground"
              >
                {t("Been here before")}
              </p>
              <Autocomplete.List
                aria-label={t("Customers who have been here before")}
              >
                {(customer: Customer) => (
                  <Autocomplete.Item
                    key={`${customer.name} ${customer.phone}`}
                    value={customer}
                    className="flex min-h-14 cursor-pointer flex-col justify-center px-4 py-2 select-none data-highlighted:bg-accent"
                    onClick={() => {
                      setTyped("");
                      onChoose(customer);
                    }}
                  >
                    <span className="font-semibold break-words">
                      {customer.name}
                    </span>{" "}
                    <span className="text-sm break-words text-muted-foreground">
                      {t("{phone}, last here {time}", {
                        phone: customer.phone ?? t("No phone number"),
                        time: describeDayAndTime(
                          customer.lastOrderAt,
                          timeZone,
                          now,
                        ),
                      })}
                    </span>
                  </Autocomplete.Item>
                )}
              </Autocomplete.List>
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>
      {hasFailed ? (
        <FieldDescription id={hintId} role="status">
          {t(
            "Earlier customers can't be looked up right now. Type the details instead.",
          )}
        </FieldDescription>
      ) : null}
      <FieldError id={errorId} errors={errors} />
    </Field>
  );
}
