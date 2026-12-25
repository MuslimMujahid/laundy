import { useStore } from "@tanstack/react-form";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Choice } from "@/components/forms/choice";
import { TextField } from "@/components/forms/text-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  FieldGroup,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { useAppForm } from "@/lib/hooks/forms";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import type { PriceList, ServiceUnit } from "@/lib/services/api/shop/shop.api";
import {
  createPriceSchema,
  describeChanges,
  describeDropped,
  hasUnreadablePrice,
  noChanges,
  toPriceVariables,
  type PriceChange,
} from "./price-schema";

type PriceFormProps = {
  /** The prices as they are now. */
  list: PriceList;
  /** What happened to the last save. Shown beside the Save button. */
  status: ReactNode;
  /** Why saving isn't possible right now, or null when it is. */
  blockedReason: string | null;
  /** Whether what was typed must stay as it is for now. */
  isLocked: boolean;
  /** Whether the changes are now part of the list, so the form starts again. */
  isSaved: boolean;
  onEdit: () => void;
  onSubmit: (variables: ReturnType<typeof toPriceVariables>) => Promise<void>;
};

const UNIT_OPTIONS: { value: ServiceUnit; label: string }[] = [
  { value: "kg", label: "By weight (kg)" },
  { value: "piece", label: "By piece" },
];

export function PriceForm({
  list,
  status,
  blockedReason,
  isLocked,
  isSaved,
  onEdit,
  onSubmit,
}: PriceFormProps) {
  /** The prices that the last save started from. */
  const [sentList, setSentList] = useState(list);
  // Until its outcome is known, a refresh that already contains the saved
  // prices must not look like someone else's change.
  const { services, version, staffName } = isLocked ? sentList : list;
  const schema = createPriceSchema(services);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const saveButtonRef = useRef<HTMLButtonElement>(null);
  const focusHandlers = useFocusRecovery(saveButtonRef);
  const [hasSentNothing, setHasSentNothing] = useState(false);
  /** The prices that the owner's changes were last compared with. */
  const [comparedList, setComparedList] = useState(list);

  const form = useAppForm({
    defaultValues: noChanges,
    validators: { onSubmit: schema },
    listeners: { onChange: onEdit },
    onSubmit: async ({ value }) => {
      if (describeChanges(value, services).length === 0) {
        setHasSentNothing(true);
      } else if (blockedReason === null && !mustCompare) {
        // The fields are about to be locked, which would drop their focus.
        saveButtonRef.current?.focus();
        setSentList(list);
        await onSubmit(toPriceVariables(value, list));
      }
    },
  });

  type FieldName = keyof typeof form.state.fieldMeta;

  /**
   * An error can also be solved in another field, such as by no longer offering
   * the service whose name was taken. Left in place, it would block every save.
   */
  function clearErrors() {
    const names = Object.keys(form.state.fieldMeta) as FieldName[];

    for (const name of names) {
      // Undefined for a row that was removed.
      if (form.getFieldMeta(name)?.errorMap?.onSubmit) {
        form.setFieldMeta(name, (meta) => ({
          ...meta,
          errorMap: { ...meta.errorMap, onSubmit: undefined },
        }));
      }
    }
  }

  const values = useStore(form.store, (state) => state.values);
  const changes = describeChanges(values, services);
  const dropped = describeDropped(values, comparedList.services, services);

  const isEdited =
    changes.length > 0 ||
    dropped.length > 0 ||
    hasUnreadablePrice(values, services);

  const isListNew = comparedList.version !== version;
  const mustCompare = isListNew && isEdited;

  // Whatever is typed next starts from the prices that are shown now.
  if (isListNew && !isEdited) {
    setComparedList(list);
  }

  if (hasSentNothing && changes.length > 0) {
    setHasSentNothing(false);
  }

  // Before the page is painted, so that a saved change is never shown as new.
  useLayoutEffect(() => {
    if (isSaved) {
      form.reset();
    }
  }, [form, isSaved]);

  const reason = mustCompare ? "Check the new prices first." : blockedReason;

  return (
    <form
      noValidate
      aria-label="Prices"
      onSubmit={(event) => {
        event.preventDefault();
        clearErrors();
        void form.handleSubmit();
      }}
      {...focusHandlers}
    >
      <FieldGroup>
        <FieldSet disabled={isLocked}>
          <FieldLegend>Services</FieldLegend>
          {services.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              This shop has no prices yet. Add the first service, so that staff
              can take in orders.
            </p>
          ) : null}
          <FieldGroup className="gap-4">
            {services.map(({ serviceId, label, unit, amountIdr }) => (
              <form.Field key={serviceId} name={`stopped.${serviceId}`}>
                {(stopped) => (
                  <div className="flex items-start gap-3">
                    <form.Field name={`prices.${serviceId}`}>
                      {(field) => (
                        <TextField
                          id={`price-${serviceId}`}
                          label={`${label} (rupiah per ${unit})`}
                          inputMode="numeric"
                          readOnly={stopped.state.value}
                          hint={
                            stopped.state.value
                              ? "No longer offered once you save."
                              : undefined
                          }
                          value={field.state.value ?? String(amountIdr)}
                          errors={field.state.meta.errors}
                          onBlur={field.handleBlur}
                          onChange={field.handleChange}
                        />
                      )}
                    </form.Field>
                    <Button
                      type="button"
                      variant="outline"
                      className="mt-8"
                      onClick={() => stopped.handleChange((value) => !value)}
                    >
                      {stopped.state.value ? "Keep" : "Stop offering"}{" "}
                      <span className="sr-only">{label}</span>
                    </Button>
                  </div>
                )}
              </form.Field>
            ))}
          </FieldGroup>
        </FieldSet>

        <form.Field name="newServices" mode="array">
          {(rows) => (
            <FieldSet disabled={isLocked}>
              <FieldLegend>New services</FieldLegend>
              {rows.state.value.map(({ key }, index) => (
                <FieldSet
                  key={key}
                  aria-label={`New service ${index + 1}`}
                  className="rounded-lg border p-4"
                >
                  <form.Field name={`newServices[${index}].label`}>
                    {(field) => (
                      <TextField
                        id={`name-${key}`}
                        label="Name"
                        autoFocus
                        value={field.state.value}
                        errors={field.state.meta.errors}
                        onBlur={field.handleBlur}
                        onChange={field.handleChange}
                      />
                    )}
                  </form.Field>
                  <form.Field name={`newServices[${index}].unit`}>
                    {(field) => (
                      <Choice
                        name={`unit-${key}`}
                        legend="How is it counted?"
                        value={field.state.value}
                        options={UNIT_OPTIONS}
                        errors={field.state.meta.errors}
                        disabled={isLocked}
                        onChange={field.handleChange}
                      />
                    )}
                  </form.Field>
                  <form.Field name={`newServices[${index}].price`}>
                    {(field) => (
                      <TextField
                        id={`new-price-${key}`}
                        label="Price in rupiah, per kg or piece"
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
                    className="self-start"
                    onClick={() => {
                      rows.removeValue(index);
                      addButtonRef.current?.focus();
                    }}
                  >
                    Remove this row
                  </Button>
                </FieldSet>
              ))}
              <Button
                ref={addButtonRef}
                type="button"
                variant="outline"
                className="self-start"
                onClick={() =>
                  rows.pushValue({
                    key: crypto.randomUUID(),
                    label: "",
                    unit: null,
                    price: "",
                  })
                }
              >
                Add a service
              </Button>
            </FieldSet>
          )}
        </form.Field>

        <Changes changes={changes} />
        {status}
        {mustCompare ? (
          <Alert>
            <AlertTitle>The prices have changed</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
              <p>
                {staffName ?? "Someone"} set new prices while this page was
                open. Your changes now start from those.
              </p>
              {dropped.length > 0 ? (
                <ul className="list-disc pl-5">
                  {dropped.map(({ key, name, change }) => (
                    <li key={key}>
                      {name}: {change}
                    </li>
                  ))}
                </ul>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setComparedList(list)}
              >
                I have checked the new prices
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        {hasSentNothing && changes.length === 0 ? (
          <FieldError>
            Nothing is different yet. Change at least one price.
          </FieldError>
        ) : null}
        <div className="flex flex-col gap-2">
          <Button
            ref={saveButtonRef}
            type="submit"
            size="lg"
            // Keeps keyboard focus here while saving.
            focusableWhenDisabled
            disabled={reason !== null}
            aria-describedby={reason === null ? undefined : "blocked-reason"}
          >
            Save prices
          </Button>
          {reason === null ? null : (
            <p
              id="blocked-reason"
              role="status"
              className="text-sm text-muted-foreground"
            >
              {reason}
            </p>
          )}
        </div>
      </FieldGroup>
    </form>
  );
}

/** Shown before anything is saved, so that a typing mistake stands out. */
function Changes({ changes }: { changes: PriceChange[] }) {
  if (changes.length === 0) {
    return null;
  }

  return (
    <section aria-label="Changes" className="flex flex-col gap-2">
      <h2 className="text-lg font-medium">Changes</h2>
      <ul className="list-disc pl-5">
        {changes.map(({ key, name, change }) => (
          <li key={key}>
            {name}: {change}
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        For new orders only. Saved tickets keep their prices.
      </p>
    </section>
  );
}
