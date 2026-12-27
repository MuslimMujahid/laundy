import { useStore } from "@tanstack/react-form";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { TextAreaField } from "@/components/forms/text-area-field";
import { TextField } from "@/components/forms/text-field";
import { Nota } from "@/components/nota/nota";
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
import { t } from "@/lib/i18n";
import type {
  ShopDetails,
  ShopTexts,
} from "@/lib/services/api/shop-details/shop-details.api";
import { areSame, detailsSchema, toInput, toTexts } from "./details-schema";
import { exampleTicket } from "./example-ticket";

type DetailsFormProps = {
  shopName: string;
  /** The texts as they are now. */
  details: ShopDetails;
  /** The title of the page, above the fields. */
  header: ReactNode;
  /** What happened to the last save. Shown beside the Save button. */
  status: ReactNode;
  /** Why saving isn't possible right now, or null when it is. */
  blockedReason: string | null;
  /** Whether what was typed must stay as it is for now. */
  isLocked: boolean;
  onEdit: () => void;
  onSubmit: (texts: ShopTexts & { expectedVersion: number }) => Promise<void>;
};

export function DetailsForm({
  shopName,
  details,
  header,
  status,
  blockedReason,
  isLocked,
  onEdit,
  onSubmit,
}: DetailsFormProps) {
  /** The texts that the owner started from. */
  const [base, setBase] = useState(details);
  /** The version that the owner knows about. */
  const [knownVersion, setKnownVersion] = useState(details.version);
  const [hasSentNothing, setHasSentNothing] = useState(false);
  const saveButtonRef = useRef<HTMLButtonElement>(null);
  const focusHandlers = useFocusRecovery(saveButtonRef);

  const form = useAppForm({
    defaultValues: toInput(base),
    validators: { onSubmit: detailsSchema },
    listeners: {
      onChange: () => {
        setHasSentNothing(false);
        onEdit();
      },
    },
    onSubmit: async ({ value }) => {
      const texts = toTexts(value);

      if (areSame(texts, details)) {
        setHasSentNothing(true);
      } else if (reason === null) {
        // The fields are about to be locked, which would drop their focus.
        saveButtonRef.current?.focus();
        await onSubmit({ ...texts, expectedVersion: details.version });
      }
    },
  });

  const values = useStore(form.store, (state) => state.values);
  const texts = toTexts(values);

  // Until its outcome is known, a refresh that already contains the saved
  // texts must not look like someone else's change.
  const isNew = !isLocked && details.version !== knownVersion;
  const isEdited = !areSame(texts, base) && !areSame(texts, details);
  const mustChoose = isNew && isEdited;

  function startFrom(current: ShopDetails) {
    setBase(current);
    setKnownVersion(current.version);
  }

  if (isNew && !isEdited) {
    startFrom(details);
  }

  // Before the page is painted, so that the fields never show older texts.
  useLayoutEffect(() => form.reset(), [form, base]);

  const reason = mustChoose
    ? t("Choose which texts to go on with first.")
    : blockedReason;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_80mm] lg:gap-10">
      <form
        noValidate
        aria-label={t("Shop details")}
        className="flex flex-col gap-5 lg:soft-card lg:p-10 lg:pt-9"
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
        {...focusHandlers}
      >
        {header}
        <FieldGroup>
          <FieldSet disabled={isLocked}>
            <FieldLegend className="sr-only">
              {t("Texts on the nota")}
            </FieldLegend>
            <form.Field name="address">
              {({ state, handleBlur, handleChange }) => (
                <TextAreaField
                  id="address"
                  label={t("Address")}
                  hint={t("Up to 4 lines.")}
                  size="small"
                  value={state.value}
                  errors={state.meta.errors}
                  onBlur={handleBlur}
                  onChange={handleChange}
                />
              )}
            </form.Field>
            <form.Field name="phone">
              {({ state, handleBlur, handleChange }) => (
                <TextField
                  id="phone"
                  label={t("Phone number")}
                  hint={t("The number that customers may call or message.")}
                  value={state.value}
                  errors={state.meta.errors}
                  onBlur={handleBlur}
                  onChange={handleChange}
                />
              )}
            </form.Field>
            <form.Field name="terms">
              {({ state, handleBlur, handleChange }) => (
                <TextAreaField
                  id="terms"
                  label={t("Terms")}
                  hint={t(
                    "In Indonesian, because customers read them. For example what happens to laundry that nobody collects, or that is damaged. Up to 20 lines.",
                  )}
                  size="large"
                  value={state.value}
                  errors={state.meta.errors}
                  onBlur={handleBlur}
                  onChange={handleChange}
                />
              )}
            </form.Field>
          </FieldSet>
        </FieldGroup>

        {status}
        {mustChoose ? (
          <Alert>
            <AlertTitle>{t("These texts have changed")}</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
              <p>
                {t(
                  "{name} saved other texts while this page was open. Saving what you typed replaces all of them.",
                  { name: details.staffName ?? t("Someone") },
                )}
              </p>
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => startFrom(details)}
                >
                  {t("Show the new texts")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setKnownVersion(details.version)}
                >
                  {t("Keep what I typed")}
                </Button>
              </div>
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

      <section aria-label={t("Example")} className="flex flex-col gap-3">
        <h2 className="text-lg font-bold lg:text-xl">
          {t("How a nota looks")}
        </h2>
        <Nota
          ticket={exampleTicket}
          shopName={shopName}
          texts={texts}
          confirmedAt={0}
        />
      </section>
    </div>
  );
}
