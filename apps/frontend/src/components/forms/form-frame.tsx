import { useId, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

export type FormFrameProps = {
  /** Why nothing can be sent right now, or null. */
  blockedReason: string | null;
  onCancel: () => void;
};

type FrameProps = FormFrameProps & {
  title: string;
  description?: ReactNode;
  submitLabel: string;
  submitVariant?: ComponentProps<typeof Button>["variant"];
  cancelLabel?: string;
  onSubmit: () => void;
  children: ReactNode;
};

/** A form that opens inside a page, with a way back. */
export function FormFrame({
  title,
  description,
  submitLabel,
  submitVariant,
  cancelLabel = t("Cancel"),
  blockedReason,
  onSubmit,
  onCancel,
  children,
}: FrameProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const reasonId = `${id}-reason`;

  return (
    <form
      noValidate
      aria-labelledby={titleId}
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();

        // A disabled button doesn't stop every way of submitting a form.
        if (blockedReason === null) {
          onSubmit();
        }
      }}
    >
      <div>
        <h3 id={titleId} className="text-xl font-bold">
          {title}
        </h3>
        {description ? (
          <div className="mt-1 break-words text-muted-foreground">
            {description}
          </div>
        ) : null}
      </div>
      {children}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-col-reverse gap-3 sm:flex-row">
          <Button type="button" variant="outline" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            type="submit"
            variant={submitVariant}
            focusableWhenDisabled
            disabled={blockedReason !== null}
            aria-describedby={reasonId}
          >
            {submitLabel}
          </Button>
        </div>
        <p
          id={reasonId}
          role="status"
          className="text-muted-foreground sm:pl-2"
        >
          {blockedReason}
        </p>
      </div>
    </form>
  );
}
