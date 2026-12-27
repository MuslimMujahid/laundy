import { useStore } from "@tanstack/react-form";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Choice } from "@/components/forms/choice";
import { describedBy, type FieldProps } from "@/components/forms/field-props";
import { TextField } from "@/components/forms/text-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAppForm } from "@/lib/hooks/forms";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { t } from "@/lib/i18n";
import type {
  PriceList,
  ServiceRate,
  ServiceUnit,
} from "@/lib/services/api/shop/shop.api";
import { cn } from "@/lib/utils/cn";
import { formatRupiah, nameUnit } from "@/lib/utils/pricing";
import {
  createPriceSchema,
  describeChanges,
  describeDropped,
  listUnreadable,
  noChanges,
  toPriceVariables,
  type PriceChange,
} from "./price-schema";

type PriceFormProps = {
  /** The prices as they are now. */
  list: PriceList;
  /** The title of the page, above the services. */
  header: ReactNode;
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

const UNIT_OPTIONS: { value: ServiceUnit; label: () => string }[] = [
  { value: "kg", label: () => t("By weight (kg)") },
  { value: "piece", label: () => t("By piece") },
];

export function PriceForm({
  list,
  header,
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

  const unreadable = listUnreadable(values, services);

  const isEdited =
    changes.length > 0 || dropped.length > 0 || unreadable.length > 0;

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

  const reason = mustCompare ? t("Check the new prices first.") : blockedReason;

  return (
    <form
      noValidate
      aria-label={t("Prices")}
      className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,27.5rem)] lg:gap-10"
      onSubmit={(event) => {
        event.preventDefault();
        clearErrors();
        void form.handleSubmit();
      }}
      {...focusHandlers}
    >
      <FieldGroup className="gap-4 lg:gap-7 lg:soft-card lg:p-10 lg:pt-9">
        {header}
        <FieldSet
          disabled={isLocked}
          className="gap-0 px-4 max-lg:soft-card lg:px-0"
        >
          <FieldLegend className="sr-only">{t("Services")}</FieldLegend>
          {services.length === 0 ? (
            <p className="py-4">
              {t(
                "This shop has no prices yet. Add the first service, so that staff can take in orders.",
              )}
            </p>
          ) : null}
          {services.map((service) => (
            <form.Field
              key={service.serviceId}
              name={`stopped.${service.serviceId}`}
            >
              {(stopped) => (
                <form.Field name={`prices.${service.serviceId}`}>
                  {(field) => (
                    <PriceRow
                      service={service}
                      isStopped={stopped.state.value ?? false}
                      value={
                        field.state.value ??
                        formatRupiah(service.amountIdr).slice(2)
                      }
                      errors={field.state.meta.errors}
                      onBlur={field.handleBlur}
                      onChange={field.handleChange}
                      onStoppedChange={stopped.handleChange}
                    />
                  )}
                </form.Field>
              )}
            </form.Field>
          ))}
        </FieldSet>

        <form.Field name="newServices" mode="array">
          {(rows) => (
            <FieldSet disabled={isLocked} className="gap-4">
              <FieldLegend className="sr-only">{t("New services")}</FieldLegend>
              {rows.state.value.map(({ key }, index) => (
                <FieldSet
                  key={key}
                  aria-label={t("New service {number}", { number: index + 1 })}
                  className="gap-6 rounded-lg border-[1.5px] border-input bg-card p-4 lg:p-6"
                >
                  <p aria-hidden="true" className="text-lg font-bold">
                    {t("New service")}
                  </p>
                  <div className="flex flex-col gap-6 @lg/field-group:flex-row @lg/field-group:gap-5">
                    <form.Field name={`newServices[${index}].label`}>
                      {(field) => (
                        <TextField
                          id={`name-${key}`}
                          label={t("Name")}
                          autoFocus
                          value={field.state.value}
                          errors={field.state.meta.errors}
                          onBlur={field.handleBlur}
                          onChange={field.handleChange}
                        />
                      )}
                    </form.Field>
                    <form.Field name={`newServices[${index}].price`}>
                      {(field) => (
                        <TextField
                          id={`new-price-${key}`}
                          label={t("Price in rupiah, per kg or piece")}
                          inputMode="numeric"
                          value={field.state.value}
                          errors={field.state.meta.errors}
                          onBlur={field.handleBlur}
                          onChange={field.handleChange}
                        />
                      )}
                    </form.Field>
                  </div>
                  <form.Field name={`newServices[${index}].unit`}>
                    {(field) => (
                      <Choice
                        name={`unit-${key}`}
                        legend={t("How is it counted?")}
                        value={field.state.value}
                        options={UNIT_OPTIONS.map(({ value, label }) => ({
                          value,
                          label: label(),
                        }))}
                        errors={field.state.meta.errors}
                        disabled={isLocked}
                        onChange={field.handleChange}
                      />
                    )}
                  </form.Field>
                  <Button
                    type="button"
                    variant="outline"
                    className="sm:self-start"
                    onClick={() => {
                      rows.removeValue(index);
                      addButtonRef.current?.focus();
                    }}
                  >
                    {t("Remove this row")}
                  </Button>
                </FieldSet>
              ))}
              <Button
                ref={addButtonRef}
                type="button"
                variant="outline"
                className="sm:self-start"
                onClick={() =>
                  rows.pushValue({
                    key: crypto.randomUUID(),
                    label: "",
                    unit: null,
                    price: "",
                  })
                }
              >
                {t("Add a service")}
              </Button>
            </FieldSet>
          )}
        </form.Field>
      </FieldGroup>

      <div className="flex flex-col gap-4 lg:gap-5">
        <Changes
          changes={[
            ...changes,
            ...unreadable.map(({ serviceId, label }) => ({
              key: serviceId,
              name: label,
              change: t("Fix this price first"),
            })),
          ]}
        />
        {status}
        {mustCompare ? (
          <Alert>
            <AlertTitle>{t("The prices have changed")}</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
              <p>
                {t(
                  "{name} set new prices while this page was open. Your changes now start from those.",
                  { name: staffName ?? t("Someone") },
                )}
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
                className="h-auto min-h-11 py-2 whitespace-normal"
                onClick={() => setComparedList(list)}
              >
                {t("I have checked the new prices")}
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        {hasSentNothing && changes.length === 0 ? (
          <FieldError>
            {t("Nothing is different yet. Change at least one price.")}
          </FieldError>
        ) : null}
        <Button
          ref={saveButtonRef}
          type="submit"
          size="lg"
          // Keeps keyboard focus here while saving.
          focusableWhenDisabled
          disabled={reason !== null}
          aria-describedby={reason === null ? undefined : "blocked-reason"}
        >
          {t("Save prices")}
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

type PriceRowProps = Omit<FieldProps, "id"> & {
  service: ServiceRate;
  /** Whether it won't be offered any more. */
  isStopped: boolean;
  onStoppedChange: (isStopped: boolean) => void;
};

function PriceRow({
  service: { serviceId, label, unit },
  isStopped,
  value,
  errors,
  onBlur,
  onChange,
  onStoppedChange,
}: PriceRowProps) {
  const id = `price-${serviceId}`;
  const hasError = errors.length > 0;

  return (
    <Field
      data-invalid={hasError}
      className="gap-2 border-b py-4 last-of-type:border-b-0"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_8.5rem] items-center gap-x-4 gap-y-3 @lg/field-group:grid-cols-[minmax(0,1fr)_11.25rem_9rem] @lg/field-group:gap-x-5">
        <div>
          <FieldLabel
            htmlFor={id}
            className={cn(
              "text-lg font-semibold",
              isStopped && "text-muted-foreground",
            )}
          >
            <span>
              {label}{" "}
              <span className="sr-only">
                {t("(rupiah per {unit})", { unit: nameUnit(unit) })}
              </span>
            </span>
          </FieldLabel>
          <FieldDescription id={`${id}-hint`}>
            {isStopped
              ? t("No longer offered once you save")
              : t("Per {unit}", { unit: nameUnit(unit) })}
          </FieldDescription>
        </div>
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-muted-foreground"
          >
            Rp
          </span>
          <Input
            id={id}
            className="pl-11.5 font-semibold"
            inputMode="numeric"
            autoComplete="off"
            readOnly={isStopped}
            value={value}
            aria-invalid={hasError}
            aria-describedby={describedBy(
              `${id}-hint`,
              hasError && `${id}-error`,
            )}
            onBlur={onBlur}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          className="justify-self-start @lg/field-group:w-full"
          aria-label={`${isStopped ? t("Keep") : t("Stop offering")} ${label}`}
          onClick={() => onStoppedChange(!isStopped)}
        >
          {isStopped ? t("Keep") : t("Stop offering")}
        </Button>
      </div>
      <FieldError id={`${id}-error`} errors={errors} />
    </Field>
  );
}

/** Shown before anything is saved, so that a typing mistake stands out. */
function Changes({ changes }: { changes: PriceChange[] }) {
  return (
    <section
      aria-label={t("Changes")}
      className="flex flex-col gap-3 soft-card p-4 lg:gap-4 lg:p-6"
    >
      <h2 className="text-lg font-bold lg:text-xl">{t("Changes")}</h2>
      {changes.length === 0 ? (
        <p className="text-muted-foreground">
          {t("Nothing is different yet.")}
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {changes.map(({ key, name, change }) => (
            <li key={key}>
              <span className="block font-semibold break-words">
                {name}
                <span className="sr-only">: </span>
              </span>
              {change}
            </li>
          ))}
        </ul>
      )}
      <p className="text-muted-foreground lg:border-t lg:pt-4">
        {t("For new orders only. Saved tickets keep their prices.")}
      </p>
    </section>
  );
}
