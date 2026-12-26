import { z } from "zod";
import { Choice } from "@/components/forms/choice";
import { choiceSchema } from "@/components/forms/choice-schema";
import { FormFrame, type FormFrameProps } from "@/components/forms/form-frame";
import { useAppForm } from "@/lib/hooks/forms";
import type {
  Ticket,
  TicketCheckResult,
} from "@/lib/services/api/tickets/tickets.api";
import { formatRupiah } from "@/lib/utils/pricing";

type CheckOption = { value: TicketCheckResult; label: string };

/** Only what is possible, going by what the backup has. */
function getOptions({ payment, holds, totalIdr }: Ticket): CheckOption[] {
  const isOnHold = holds.some(({ resolution }) => !resolution);
  const total = formatRupiah(totalIdr);

  return [
    {
      value: "as_recorded",
      label: payment
        ? "The laundry is still here"
        : "The laundry is still here, and hasn't been paid",
    },
    ...(payment
      ? []
      : [
          {
            value: "paid" as const,
            label: `The laundry is still here, and the customer has paid ${total}`,
          },
        ]),
    ...(isOnHold
      ? []
      : [
          {
            value: "handed_over" as const,
            label: payment
              ? "The customer has the laundry already"
              : `The customer has the laundry already, and has paid ${total}`,
          },
        ]),
  ];
}

const createCheckSchema = (options: CheckOption[]) =>
  z.object({
    result: choiceSchema(
      options.map(({ value }) => value),
      "Choose what you found out",
    ),
  });

type CheckSchema = ReturnType<typeof createCheckSchema>;

const emptyCheck: z.input<CheckSchema> = { result: null };

type CheckFormProps = FormFrameProps & {
  ticket: Ticket;
  onSubmit: (values: z.infer<CheckSchema>) => Promise<void>;
};

export function CheckForm({ ticket, onSubmit, ...frame }: CheckFormProps) {
  // A hold may be settled while this is open.
  const options = getOptions(ticket);
  const schema = createCheckSchema(options);
  const isOnHold = ticket.holds.some(({ resolution }) => !resolution);

  const form = useAppForm({
    defaultValues: emptyCheck,
    validators: { onSubmit: schema },
    onSubmit: ({ value }) => onSubmit(schema.parse(value)),
  });

  return (
    <FormFrame
      label="Check this order"
      submitLabel="Save the check"
      onSubmit={() => void form.handleSubmit()}
      {...frame}
    >
      <form.Field name="result">
        {(field) => (
          <Choice
            startsFocused
            name="check-result"
            legend="What did you find out?"
            hint="Look for the bag, the paper ticket and the money before you choose. This can't be undone."
            value={field.state.value}
            options={options}
            errors={field.state.meta.errors}
            onChange={field.handleChange}
          />
        )}
      </form.Field>
      {isOnHold ? (
        <p>
          If the customer has the laundry already, cancel and settle the hold
          below first.
        </p>
      ) : (
        <p>
          If it was put on hold since the backup, cancel and put it on hold
          again first.
        </p>
      )}
      {ticket.payment ? null : (
        <p>
          If it was corrected or cancelled since the backup, choose the first
          answer, then correct or cancel it again.
        </p>
      )}
    </FormFrame>
  );
}
