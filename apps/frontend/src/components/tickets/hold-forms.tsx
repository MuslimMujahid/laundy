import { Choice } from "@/components/forms/choice";
import { choiceSchema } from "@/components/forms/choice-schema";
import { z } from "zod";
import { useAppForm } from "@/lib/hooks/forms";
import type {
  Hold,
  HoldKind,
  HoldProof,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import { FormFrame, type FormFrameProps } from "@/components/forms/form-frame";
import { HOLD_LABELS } from "./hold-labels";
import { ReasonField, reasonSchema } from "./reason-field";

const HOLD_QUESTIONS: Record<HoldKind, string> = {
  lost_ticket: "The customer has lost their ticket",
  dispute: "The customer disputes the order",
};

const createHoldSchema = (kinds: HoldKind[]) =>
  z.object({
    kind: choiceSchema(kinds, "Choose why the laundry can't be handed over"),
    reason: reasonSchema("Enter what happened"),
  });

type HoldSchema = ReturnType<typeof createHoldSchema>;

type PutOnHoldInput = z.infer<HoldSchema>;

const emptyHold: z.input<HoldSchema> = { kind: null, reason: "" };

type PutOnHoldFormProps = FormFrameProps & {
  reference: string;
  /** The kinds of hold that aren't open yet. */
  kinds: HoldKind[];
  onSubmit: (values: PutOnHoldInput) => Promise<void>;
};

export function PutOnHoldForm({
  reference,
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
      title={`Put ${reference} on hold`}
      submitLabel="Put on hold"
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
      <form.Field name="kind">
        {(field) => (
          <Choice
            startsFocused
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

type SettleHoldFormProps = FormFrameProps & {
  /** What was written down when the ticket was put on hold. */
  description: string;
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
      title="Settle the lost ticket"
      submitLabel="Accept the proof"
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
      <form.Field name="proof">
        {(field) => (
          <Choice
            startsFocused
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
      title="Settle the dispute"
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
  hold: { kind, reason },
  ticket: { reference, customerPhone },
  ...form
}: Omit<SettleHoldFormProps, "description"> & { hold: Hold; ticket: Ticket }) {
  const description = `${HOLD_LABELS[kind]}: ${reason}`;

  return kind === "lost_ticket" ? (
    <LostTicketForm
      reference={reference}
      customerPhone={customerPhone}
      description={description}
      {...form}
    />
  ) : (
    <DisputeForm description={description} {...form} />
  );
}
