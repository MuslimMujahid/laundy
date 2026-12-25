import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export type FormFrameProps = {
  /** Why nothing can be sent right now, or null. */
  blockedReason: string | null;
  /** The element that shows this reason. */
  blockedReasonId: string;
  onCancel: () => void;
};

type FrameProps = FormFrameProps & {
  label: string;
  submitLabel: string;
  cancelLabel?: string;
  onSubmit: () => void;
  children: ReactNode;
};

/** A form that opens inside a section of a ticket. */
export function FormFrame({
  label,
  submitLabel,
  cancelLabel = "Cancel",
  blockedReason,
  blockedReasonId,
  onSubmit,
  onCancel,
  children,
}: FrameProps) {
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
          {cancelLabel}
        </Button>
        <Button
          type="submit"
          focusableWhenDisabled
          disabled={blockedReason !== null}
          aria-describedby={blockedReasonId}
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
