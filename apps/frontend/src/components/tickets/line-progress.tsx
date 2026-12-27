import {
  CheckIcon,
  CircleDashedIcon,
  ClockIcon,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { singlePress } from "@/components/forms/single-press";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import type {
  LineChangeRequest,
  LineProgress as Progress,
  TicketLine,
} from "@/lib/services/api/tickets/tickets.api";
import { cn } from "@/lib/utils/cn";
import { formatQuantity, formatRupiah } from "@/lib/utils/pricing";
import { getLineButtonId } from "./line-button-id";
import { PROGRESS_LABELS } from "./progress-labels";

/** Shared with the total, which stands below the amounts. */
export const SERVICE_COLUMNS = {
  withButton:
    "grid-cols-[minmax(0,1fr)_auto] @xs:grid-cols-[minmax(0,1fr)_auto_6.5rem] @2xl:grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_8rem_6.5rem_6.5rem]",
  plain:
    "grid-cols-[minmax(0,1fr)_auto] @2xl:grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_8rem_6.5rem]",
};

type LineProgressProps = {
  line: TicketLine;
  canChange: boolean;
  /** ID of the text saying why nothing can be changed now, or null. */
  blockedReasonId: string | null;
  /** What happened to the last change of this line. */
  status: ReactNode;
  onReopen: () => void;
  onChange: (request: LineChangeRequest) => Promise<void>;
};

const NEXT_STEPS = {
  received: { change: "start", action: () => t("Start") },
  in_progress: { change: "finish", action: () => t("Finish") },
  ready: { change: "reopen", action: () => t("Reopen") },
} as const;

const STATUS_STYLES: Record<Progress, { icon: LucideIcon; color: string }> = {
  received: { icon: CircleDashedIcon, color: "text-muted-foreground" },
  in_progress: { icon: ClockIcon, color: "text-foreground" },
  ready: { icon: CheckIcon, color: "text-success" },
};

/** One service with the only change its progress allows. */
export function LineProgress({
  line,
  canChange,
  blockedReasonId,
  status,
  onReopen,
  onChange,
}: LineProgressProps) {
  const { id: lineId, label, progress, revision, unit } = line;
  const { change, action } = NEXT_STEPS[progress];
  const { icon: Icon, color } = STATUS_STYLES[progress];

  return (
    <li data-outcome-area className="flex flex-col gap-3 border-b py-2.5">
      <div
        className={cn(
          "grid min-h-11 items-center gap-x-4 gap-y-0.5",
          SERVICE_COLUMNS[canChange ? "withButton" : "plain"],
        )}
      >
        <p className="font-semibold break-words">{label}</p>{" "}
        <p className="col-start-1 row-start-2 text-sm text-muted-foreground @2xl:col-start-auto @2xl:row-start-auto @2xl:text-base">
          {t("{quantity} at {price}", {
            quantity: formatQuantity(line.quantity, unit),
            price: formatRupiah(line.unitPriceIdr),
          })}{" "}
        </p>
        <p
          className={cn(
            "col-start-2 row-start-2 flex items-center justify-self-end text-sm font-semibold gap-1.5 @2xl:col-start-3 @2xl:row-start-1 @2xl:justify-self-start @2xl:gap-2 @2xl:text-base",
            color,
          )}
        >
          <Icon
            aria-hidden="true"
            className="size-4 shrink-0 stroke-[2.5] @2xl:size-5"
          />
          {PROGRESS_LABELS[progress]()}{" "}
        </p>
        <p className="col-start-2 row-start-1 justify-self-end font-semibold tabular-nums @2xl:col-start-4">
          {formatRupiah(line.amountIdr)}
        </p>
        {canChange ? (
          <Button
            id={getLineButtonId(lineId)}
            variant="outline"
            className="col-span-2 mt-1.5 w-full @xs:col-span-1 @xs:col-start-3 @xs:row-span-2 @xs:row-start-1 @xs:mt-0 @xs:w-26 @2xl:col-start-5 @2xl:row-span-1"
            // Stays focusable, so keyboard users keep their place while saving.
            focusableWhenDisabled
            data-next-focus
            disabled={blockedReasonId !== null}
            aria-label={`${action()} ${label}`}
            aria-describedby={blockedReasonId ?? undefined}
            {...singlePress(() => {
              if (change === "reopen") {
                onReopen();
              } else {
                void onChange({ lineId, change, expectedRevision: revision });
              }
            })}
          >
            {action()}
          </Button>
        ) : null}
      </div>
      {status}
    </li>
  );
}
