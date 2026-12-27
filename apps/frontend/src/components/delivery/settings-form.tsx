import { useStore } from "@tanstack/react-form";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { TextField } from "@/components/forms/text-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { useAppForm } from "@/lib/hooks/forms";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { t } from "@/lib/i18n";
import type { DeliverySettings } from "@/lib/services/api/delivery/delivery.api";
import {
  areSame,
  createFeeInput,
  MOST_FEES,
  needsFees,
  settingsSchema,
  toInput,
  toValues,
  type SettingsValues,
} from "./settings-schema";

/** Each works without the other. */
const SERVICES = [
  {
    name: "offersPickup",
    id: "offers-pickup",
    label: () => t("This shop fetches laundry from customers"),
    hint: () =>
      t(
        "Counter staff can then save where to go and when. Requests that are still open stay when you turn this off.",
      ),
  },
  {
    name: "offersDelivery",
    id: "offers-delivery",
    label: () => t("This shop brings laundry to customers"),
    hint: () =>
      t(
        "Staff can then choose it for an order. Orders that already have it keep it when you turn this off.",
      ),
  },
] as const;

type SettingsFormProps = {
  /** The settings as they are now. */
  settings: DeliverySettings;
  /** Who saved them, above the fields. */
  header: ReactNode;
  /** What happened to the last save. Shown beside the Save button. */
  status: ReactNode;
  /** Why saving isn't possible right now, or null when it is. */
  blockedReason: string | null;
  /** Whether what was entered must stay as it is for now. */
  isLocked: boolean;
  onEdit: () => void;
  onSubmit: (
    values: SettingsValues & { expectedVersion: number },
  ) => Promise<void>;
};

export function SettingsForm({
  settings,
  header,
  status,
  blockedReason,
  isLocked,
  onEdit,
  onSubmit,
}: SettingsFormProps) {
  /** The settings that the owner started from. */
  const [base, setBase] = useState(settings);
  const [hasSentNothing, setHasSentNothing] = useState(false);
  const saveButtonRef = useRef<HTMLButtonElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const focusHandlers = useFocusRecovery(saveButtonRef);

  const form = useAppForm({
    defaultValues: toInput(base),
    validators: { onSubmit: settingsSchema },
    listeners: {
      onChange: () => {
        setHasSentNothing(false);
        onEdit();
      },
    },
    onSubmit: async ({ value }) => {
      const values = toValues(value, base);

      if (areSame(values, settings)) {
        setHasSentNothing(true);
      } else if (reason === null) {
        // The fields are about to be locked, which would drop their focus.
        saveButtonRef.current?.focus();
        await onSubmit({ ...values, expectedVersion: settings.version });
      }
    },
  });

  /**
   * An error can also be solved in another row, such as one that had the same
   * name. Left in place, it would block every later save.
   */
  function clearErrors() {
    for (const name of Object.keys(form.state.fieldMeta)) {
      const field = name as "fees";

      if (form.getFieldMeta(field)?.errorMap?.onSubmit) {
        form.setFieldMeta(field, (meta) => ({
          ...meta,
          errorMap: { ...meta.errorMap, onSubmit: undefined },
        }));
      }
    }
  }

  const values = toValues(
    useStore(form.store, (state) => state.values),
    base,
  );

  // Until its outcome is known, a refresh that already contains what was saved
  // must not look like someone else's change.
  const isNew = !isLocked && settings.version !== base.version;

  const isEdited = !areSame(values, base) && !areSame(values, settings);
  const mustChoose = isNew && isEdited;

  if (isNew && !isEdited) {
    setBase(settings);
  }

  // Before the page is painted, so that the fields never show older settings.
  useLayoutEffect(() => form.reset(), [form, base]);

  const reason = mustChoose
    ? t("Look at the new settings first.")
    : blockedReason;

  return (
    <form
      noValidate
      aria-label={t("Pickup and delivery")}
      className="flex max-w-200 flex-col gap-5 lg:soft-card lg:p-10 lg:pt-9"
      onSubmit={(event) => {
        event.preventDefault();
        clearErrors();
        void form.handleSubmit();
      }}
      {...focusHandlers}
    >
      {header}
      <FieldGroup>
        {SERVICES.map(({ name, id, label, hint }) => (
          <form.Field
            key={name}
            name={name}
            listeners={{
              onChange: ({ value }) => {
                if (value && form.getFieldValue("fees").length === 0) {
                  form.pushFieldValue("fees", createFeeInput());
                }
              },
            }}
          >
            {(field) => (
              <Field orientation="horizontal">
                <Checkbox
                  id={id}
                  disabled={isLocked}
                  checked={field.state.value}
                  aria-describedby={`${id}-hint`}
                  onBlur={field.handleBlur}
                  onCheckedChange={field.handleChange}
                />
                <FieldContent>
                  <FieldLabel htmlFor={id}>{label()}</FieldLabel>
                  <FieldDescription id={`${id}-hint`}>
                    {hint()}
                  </FieldDescription>
                </FieldContent>
              </Field>
            )}
          </form.Field>
        ))}

        {needsFees(values) ? (
          <form.Field name="fees" mode="array">
            {(rows) => (
              <FieldSet disabled={isLocked} className="gap-4">
                <div className="flex flex-col gap-1">
                  <FieldLegend className="mb-0">{t("Fees")}</FieldLegend>
                  <FieldDescription>
                    {t(
                      "What the customer pays on top, such as for each distance. Staff choose one of these for each order, also if it is both fetched and brought back. Customers see the name on the nota.",
                    )}
                  </FieldDescription>
                </div>
                <ul className="flex flex-col gap-4">
                  {rows.state.value.map(({ key }, index) => (
                    <li
                      key={key}
                      className="grid grid-cols-[minmax(0,1fr)_minmax(0,8.5rem)] items-start gap-x-3 gap-y-3 border-b pb-4 @lg/field-group:grid-cols-[minmax(0,1fr)_11.25rem_auto] @lg/field-group:gap-x-5"
                    >
                      <form.Field name={`fees[${index}].name`}>
                        {(field) => (
                          <TextField
                            id={`fee-name-${key}`}
                            label={t("Name")}
                            value={field.state.value}
                            errors={field.state.meta.errors}
                            onBlur={field.handleBlur}
                            onChange={field.handleChange}
                          />
                        )}
                      </form.Field>
                      <form.Field name={`fees[${index}].amount`}>
                        {(field) => (
                          <TextField
                            id={`fee-amount-${key}`}
                            label={t("Rupiah")}
                            inputMode="numeric"
                            value={field.state.value}
                            errors={field.state.meta.errors}
                            onBlur={field.handleBlur}
                            onChange={field.handleChange}
                          />
                        )}
                      </form.Field>
                      <Button
                        type="button"
                        variant="outline"
                        className="col-span-2 justify-self-start @lg/field-group:col-span-1 @lg/field-group:mt-8.5"
                        aria-label={t("Remove fee {number}", {
                          number: index + 1,
                        })}
                        onClick={() => {
                          rows.removeValue(index);
                          addButtonRef.current?.focus();
                        }}
                      >
                        {t("Remove")}
                      </Button>
                    </li>
                  ))}
                </ul>
                <FieldError errors={rows.state.meta.errors} />
                <Button
                  ref={addButtonRef}
                  type="button"
                  variant="outline"
                  className="sm:self-start"
                  disabled={rows.state.value.length >= MOST_FEES}
                  onClick={() => rows.pushValue(createFeeInput())}
                >
                  {t("Add a fee")}
                </Button>
              </FieldSet>
            )}
          </form.Field>
        ) : null}
      </FieldGroup>

      {status}
      {mustChoose ? (
        <Alert>
          <AlertTitle>{t("These settings have changed")}</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <p>
              {t(
                "{name} saved other settings while this page was open. Yours start again from those.",
                { name: settings.staffName ?? t("Someone") },
              )}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => setBase(settings)}
            >
              {t("Show the new settings")}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {hasSentNothing ? (
        <FieldError>{t("Nothing is different yet.")}</FieldError>
      ) : null}
      <div className="flex flex-col items-start gap-2">
        <Button
          ref={saveButtonRef}
          type="submit"
          size="lg"
          className="w-full sm:w-auto"
          // Keeps keyboard focus here while saving.
          focusableWhenDisabled
          disabled={reason !== null}
          aria-describedby={reason === null ? undefined : "blocked-reason"}
        >
          {t("Save")}
        </Button>
        {reason === null ? null : (
          <p
            id="blocked-reason"
            role="status"
            className="text-muted-foreground"
          >
            {reason}
          </p>
        )}
      </div>
    </form>
  );
}
