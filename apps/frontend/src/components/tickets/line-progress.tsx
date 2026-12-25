import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { LineChangeRequest } from "@/lib/hooks/use-line-progress";
import type { TicketLine } from "@/lib/services/api/tickets/tickets.api";
import { formatQuantity } from "@/lib/utils/pricing";
import { PROGRESS_LABELS } from "./progress-labels";
import { ReopenForm } from "./reopen-form";

type LineProgressProps = {
  line: TicketLine;
  canChange: boolean;
  /** ID of the text saying why nothing can be changed now, or null. */
  blockedReasonId: string | null;
  /** What happened to the last change of this line. */
  status: ReactNode;
  onChange: (request: LineChangeRequest) => Promise<void>;
};

const NEXT_STEPS = {
  received: { change: "start", action: "Start" },
  in_progress: { change: "finish", action: "Finish" },
  ready: { change: "reopen", action: "Reopen" },
} as const;

/** One service with the only change its progress allows. */
export function LineProgress({
  line,
  canChange,
  blockedReasonId,
  status,
  onChange,
}: LineProgressProps) {
  // The revision being reopened, so the form closes once that has happened.
  const [reopening, setReopening] = useState<number | null>(null);
  const [hasClosedForm, setHasClosedForm] = useState(false);

  const { id: lineId, label, progress, revision } = line;
  const { change, action } = NEXT_STEPS[progress];
  const isReopening = progress === "ready" && reopening === revision;
  const isBlocked = blockedReasonId !== null;

  return (
    <li className="flex flex-col gap-3 border-b py-3 last:border-b-0">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="font-medium">
            {label}, {formatQuantity(line.quantity, line.unit)}
          </p>
          <p className="text-sm text-muted-foreground">
            {PROGRESS_LABELS[progress]}
          </p>
        </div>
        {canChange && !isReopening ? (
          <Button
            variant={change === "reopen" ? "outline" : "default"}
            // Stays focusable, so keyboard users keep their place while saving.
            focusableWhenDisabled
            data-next-focus
            autoFocus={hasClosedForm}
            disabled={isBlocked}
            aria-label={`${action} ${label}`}
            aria-describedby={blockedReasonId ?? undefined}
            // The next step takes this button's place. Holding Enter or
            // double-clicking must not also take that step.
            onKeyDown={(event) => {
              if (event.repeat) {
                event.preventDefault();
              }
            }}
            onClick={(event) => {
              if (event.detail > 1) {
                return;
              }

              if (change === "reopen") {
                setReopening(revision);
                setHasClosedForm(true);
              } else {
                void onChange({ lineId, change, expectedRevision: revision });
              }
            }}
          >
            {action}
          </Button>
        ) : null}
      </div>

      {canChange && isReopening ? (
        <ReopenForm
          lineId={lineId}
          label={label}
          isBlocked={isBlocked}
          onCancel={() => setReopening(null)}
          onSubmit={(reason) =>
            onChange({
              lineId,
              change: "reopen",
              expectedRevision: revision,
              reason,
            })
          }
        />
      ) : null}

      {status}
    </li>
  );
}
