import { useLayoutEffect, useRef, type ReactNode } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useAppForm } from "@/lib/hooks/forms";
import type {
  Hold,
  HoldKind,
  HoldProof,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import { ReasonField, reasonSchema } from "./reason-field";

type FormProps = {
  /** Why nothing can be sent right now, or null. */
  blockedReason: string | null;
  onCancel: () => void;
};

type ChoiceProps<Value extends string> = {
  name: string;
  legend: string;
  hint?: string;
  value: Value | null;
  options: { value: Value; label: string }[];
  errors: ({ message?: string } | undefined)[];
  onChange: (value: Value) => void;
};

/** One of a few answers, none of them chosen in advance. */
function Choice<Value extends string>({
  name,
  legend,
  hint,
  value,
  options,
  errors,
  onChange,
}: ChoiceProps<Value>) {
  const groupRef = useRef<HTMLDivElement>(null);
  const hasError = errors.length > 0;

  // The first thing to answer. The radio buttons ignore `autoFocus`.
  useLayoutEffect(
    () => groupRef.current?.querySelector<HTMLElement>("[role=radio]")?.focus(),
    [],
  );

  const describedBy = [
    hint ? `${name}-hint` : null,
    hasError ? `${name}-error` : null,
  ]
    .filter((id) => id !== null)
    .join(" ");

  return (
    <FieldSet>
      <FieldLegend id={`${name}-legend`} variant="label">
        {legend}
      </FieldLegend>
      {hint ? (
        <FieldDescription id={`${name}-hint`}>{hint}</FieldDescription>
      ) : null}
      <RadioGroup
        ref={groupRef}
        aria-labelledby={`${name}-legend`}
        aria-describedby={describedBy || undefined}
        aria-invalid={hasError}
        value={value}
        onValueChange={(chosen) => onChange(chosen as Value)}
      >
        {options.map((option) => (
          <Field key={option.value} orientation="horizontal">
            <RadioGroupItem
              id={`${name}-${option.value}`}
              value={option.value}
            />
            <FieldLabel htmlFor={`${name}-${option.value}`}>
              {option.label}
            </FieldLabel>
          </Field>
        ))}
      </RadioGroup>
      <FieldError id={`${name}-error`} errors={errors} />
    </FieldSet>
  );
}

type FormFrameProps = FormProps & {
  label: string;
  submitLabel: string;
  onSubmit: () => void;
  children: ReactNode;
};

function FormFrame({
  label,
  submitLabel,
  blockedReason,
  onSubmit,
  onCancel,
  children,
}: FormFrameProps) {
  return (
    <form
      noValidate
      aria-label={label}
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();

        // A disabled button doesn't stop every way of submitting a form.
        if (blockedReason === null) {
          onSubmit();
        }
      }}
    >
      {children}
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          focusableWhenDisabled
          disabled={blockedReason !== null}
          aria-describedby="hold-blocked-reason"
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

const HOLD_QUESTIONS: Record<HoldKind, string> = {
  lost_ticket: "The customer has lost their ticket",
  dispute: "The customer disputes the order",
};

/** One of these values. Null until one is chosen, which is an error. */
function choiceSchema<Value extends string>(
  values: readonly Value[],
  missing: string,
) {
  return z
    .enum(values, { error: missing })
    .nullable()
    .transform((value, context) => {
      if (value === null) {
        context.addIssue({ code: "custom", message: missing });

        return z.NEVER;
      }

      return value;
    });
}

const createHoldSchema = (kinds: HoldKind[]) =>
  z.object({
    kind: choiceSchema(kinds, "Choose why the laundry can't be handed over"),
    reason: reasonSchema("Enter what happened"),
  });

type HoldSchema = ReturnType<typeof createHoldSchema>;

type PutOnHoldInput = z.infer<HoldSchema>;

const emptyHold: z.input<HoldSchema> = { kind: null, reason: "" };

type PutOnHoldFormProps = FormProps & {
  /** The kinds of hold that aren't open yet. */
  kinds: HoldKind[];
  onSubmit: (values: PutOnHoldInput) => Promise<void>;
};

export function PutOnHoldForm({
  kinds,
  onSubmit,
  ...frame
}: PutOnHoldFormProps) {
  // A colleague may open one of these holds while this form is filled in.
  const schema = createHoldSchema(kinds);

  const form = useAppForm({
    defaultValues: emptyHold,
    validators: { onSubmit: schema },
    onSubmit: ({ value }) => onSubmit(schema.parse(value)),
  });

  return (
    <FormFrame
      label="Put on hold"
      submitLabel="Put on hold"
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
      <form.Field name="kind">
        {(field) => (
          <Choice
            name="hold-kind"
            legend="Why can't the laundry be handed over?"
            value={field.state.value}
            options={kinds.map((kind) => ({
              value: kind,
              label: HOLD_QUESTIONS[kind],
            }))}
            errors={field.state.meta.errors}
            onChange={field.handleChange}
          />
        )}
      </form.Field>
      <form.Field name="reason">
        {(field) => (
          <ReasonField
            id="hold-reason"
            label="What happened?"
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

const lostTicketSchema = z.object({
  proof: choiceSchema(
    ["ticket_copy", "phone_check"],
    "Choose what shows that this is the customer",
  ),
  note: reasonSchema("Enter what you saw or heard"),
});

const disputeSchema = z.object({
  note: reasonSchema("Enter how it was settled"),
});

const emptyProof: z.input<typeof lostTicketSchema> = { proof: null, note: "" };

export type SettleHoldInput = { note: string; proof?: HoldProof };

type SettleHoldFormProps = FormProps & {
  onSubmit: (values: SettleHoldInput) => Promise<void>;
};

type LostTicketFormProps = SettleHoldFormProps & {
  reference: string;
  customerPhone: string | null;
};

function LostTicketForm({
  reference,
  customerPhone,
  onSubmit,
  ...frame
}: LostTicketFormProps) {
  const form = useAppForm({
    defaultValues: emptyProof,
    validators: { onSubmit: lostTicketSchema },
    onSubmit: ({ value }) => onSubmit(lostTicketSchema.parse(value)),
  });

  const options: { value: HoldProof; label: string }[] = [
    {
      value: "ticket_copy",
      label: `A photo or copy of the ticket that shows ${reference}`,
    },
  ];

  if (customerPhone) {
    options.push({
      value: "phone_check",
      label: `They answered a call or message to ${customerPhone}, the number on this ticket`,
    });
  }

  return (
    <FormFrame
      label="Settle the lost ticket"
      submitLabel="Accept the proof"
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
      <form.Field name="proof">
        {(field) => (
          <Choice
            name="hold-proof"
            legend="What shows that this is the customer?"
            hint="A name or an identity card isn't enough. Without one of these, cancel and keep the laundry in the shop."
            value={field.state.value}
            options={options}
            errors={field.state.meta.errors}
            onChange={field.handleChange}
          />
        )}
      </form.Field>
      <form.Field name="note">
        {(field) => (
          <ReasonField
            id="hold-note"
            label="What did you see or hear?"
            hint="Everyone who opens this ticket can read this. Leave out identity numbers and other customer details."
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

function DisputeForm({ onSubmit, ...frame }: SettleHoldFormProps) {
  const form = useAppForm({
    defaultValues: { note: "" },
    validators: { onSubmit: disputeSchema },
    onSubmit: ({ value }) => onSubmit(disputeSchema.parse(value)),
  });

  return (
    <FormFrame
      label="Settle the dispute"
      submitLabel="Settle the dispute"
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
      <form.Field name="note">
        {(field) => (
          <ReasonField
            id="hold-note"
            label="How was it settled with the customer?"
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

/** What the owner has to record before the laundry may leave again. */
export function SettleHoldForm({
  hold: { kind },
  ticket: { reference, customerPhone },
  ...form
}: SettleHoldFormProps & { hold: Hold; ticket: Ticket }) {
  return kind === "lost_ticket" ? (
    <LostTicketForm
      reference={reference}
      customerPhone={customerPhone}
      {...form}
    />
  ) : (
    <DisputeForm {...form} />
  );
}
