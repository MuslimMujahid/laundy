import { useId, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils/cn";
import { singlePress } from "./single-press";

type ConfirmPanelProps = {
  title: string;
  /** What will happen. */
  children: ReactNode;
  confirmLabel: string;
  confirmVariant?: ComponentProps<typeof Button>["variant"];
  /** Why nothing can be sent right now, or null. */
  blockedReason: string | null;
  className?: string;
  onCancel: () => void;
  onConfirm: () => void;
};

/** Asks once more before something that can't simply be undone. */
export function ConfirmPanel({
  title,
  children,
  confirmLabel,
  confirmVariant = "destructive",
  blockedReason,
  className,
  onCancel,
  onConfirm,
}: ConfirmPanelProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const textId = `${id}-text`;
  const reasonId = `${id}-reason`;

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      aria-describedby={textId}
      className={cn("flex flex-col gap-4 soft-card p-4 sm:p-6", className)}
    >
      <h3 id={titleId} className="text-xl font-bold">
        {title}
      </h3>
      <p id={textId}>{children}</p>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-col-reverse gap-3 sm:flex-row">
          <Button autoFocus variant="outline" onClick={onCancel}>
            {t("Cancel")}
          </Button>
          <Button
            variant={confirmVariant}
            focusableWhenDisabled
            disabled={blockedReason !== null}
            aria-describedby={reasonId}
            {...singlePress(onConfirm)}
          >
            {confirmLabel}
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
    </div>
  );
}
