import { useLayoutEffect, useRef } from "react";
import { z } from "zod";
import { FormFrame, type FormFrameProps } from "@/components/forms/form-frame";
import { useAppForm } from "@/lib/hooks/forms";
import type { TicketLine } from "@/lib/services/api/tickets/tickets.api";
import { getLineButtonId } from "./line-button-id";
import { ReasonField, reasonSchema } from "./reason-field";

const reopenSchema = z.object({
  reason: reasonSchema("Enter why this is being reopened"),
});

type ReopenFormProps = FormFrameProps & {
  line: Pick<TicketLine, "id" | "label">;
  onSubmit: (reason: string) => Promise<void>;
};

export function ReopenForm({
  line: { id: lineId, label },
  onSubmit,
  ...frame
}: ReopenFormProps) {
  const areaRef = useRef<HTMLDivElement>(null);

  const form = useAppForm({
    defaultValues: { reason: "" },
    validators: { onSubmit: reopenSchema },
    onSubmit: ({ value }) => onSubmit(reopenSchema.parse(value).reason),
  });

  // The service's button stays on the page, so go back to it.
  useLayoutEffect(() => {
    const area = areaRef.current?.parentElement;

    return () => {
      if (area?.contains(document.activeElement)) {
        document.getElementById(getLineButtonId(lineId))?.focus();
      }
    };
  }, [lineId]);

  return (
    <div ref={areaRef}>
      <FormFrame
        title={`Reopen ${label}`}
        submitLabel={`Reopen ${label}`}
        onSubmit={() => void form.handleSubmit()}
        {...frame}
      >
        <form.Field name="reason">
          {(field) => (
            <ReasonField
              id={`reason-${lineId}`}
              label={`Why is ${label} being reopened?`}
              autoFocus
              value={field.state.value}
              errors={field.state.meta.errors}
              onBlur={field.handleBlur}
              onChange={field.handleChange}
            />
          )}
        </form.Field>
      </FormFrame>
    </div>
  );
}
