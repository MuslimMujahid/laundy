import { useLayoutEffect, useRef, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import {
  useTicketChange,
  type ChangeNotice,
} from "@/lib/hooks/use-ticket-change";
import { t } from "@/lib/i18n";
import type {
  LineChangeRequest,
  Ticket,
  TicketLine,
} from "@/lib/services/api/tickets/tickets.api";
import { useChangeLineProgress } from "@/lib/services/api/tickets/tickets.queries";
import { cn } from "@/lib/utils/cn";
import { formatRupiah } from "@/lib/utils/pricing";
import { getBlockedReason } from "./blocked-reason";
import { LineProgress, SERVICE_COLUMNS } from "./line-progress";
import { describeAdjustment, listAdjustments } from "./priced-order";
import { describeChange } from "./progress-labels";
import { ReopenForm } from "./reopen-form";
import { WorkPart } from "./work-card";

const BLOCKED_REASON_ID = "progress-blocked-reason";

type LineWorkOptions = {
  ticket: Ticket;
  membershipId: string;
  /** Whether this person may start, finish and reopen services here. */
  canChange: boolean;
  /** Whether this page may have just cancelled the order. */
  isCancelUncertain: boolean;
};

export type LineWork = ReturnType<typeof useLineWork>;

/** Kept by the page, because the next step can also be a service. */
export function useLineWork({
  ticket,
  membershipId,
  canChange,
  isCancelUncertain,
}: LineWorkOptions) {
  const { mutateAsync: changeLineProgress } = useChangeLineProgress();
  const isOnline = useIsOnline();

  const { state, save, checkAgain } = useTicketChange<LineChangeRequest>({
    ticket,
    membershipId,
    send: changeLineProgress,
  });

  // With the revision, so the form closes once that service has changed.
  const [reopening, setReopening] = useState<Pick<
    TicketLine,
    "id" | "revision"
  > | null>(null);

  const reopenedLine = canChange
    ? ticket.lines.find(
        ({ id, revision, progress }) =>
          progress === "ready" &&
          id === reopening?.id &&
          revision === reopening.revision,
      )
    : undefined;

  const blockedReason =
    getBlockedReason(
      state.step,
      isOnline,
      t("You can change services again once the last change has been checked."),
    ) ??
    (isCancelUncertain
      ? t(
          "This order may have just been cancelled. Don't work on it until that has been checked.",
        )
      : null);

  return {
    state,
    save,
    checkAgain,
    canChange,
    blockedReason,
    /** The service whose reopening is being explained. */
    reopenedLine,
    setReopening,
  };
}

type LineOutcomeProps = { work: LineWork; lineId: string };

/** What became of the last change of this service, unless it went through. */
function LineOutcome({
  work: { state, checkAgain },
  lineId,
}: LineOutcomeProps) {
  if (state.step === "unknown" && state.change.lineId === lineId) {
    return (
      <OutcomeUnknown isChecking={state.isChecking} onCheckAgain={checkAgain} />
    );
  }

  return state.step === "stopped" && state.change.lineId === lineId ? (
    <ProgressNoticeAlert notice={state.notice} />
  ) : null;
}

/** Asks why a finished service has to be done again. */
export function ReopenPart({ work }: { work: LineWork }) {
  const { reopenedLine: line, blockedReason, save, setReopening } = work;

  return line ? (
    <WorkPart data-outcome-area>
      <LineOutcome work={work} lineId={line.id} />
      <ReopenForm
        key={line.id}
        line={line}
        blockedReason={blockedReason}
        onCancel={() => setReopening(null)}
        onSubmit={(reason) =>
          save({
            lineId: line.id,
            change: "reopen",
            expectedRevision: line.revision,
            reason,
          })
        }
      />
    </WorkPart>
  ) : null;
}

type TicketServicesProps = {
  ticket: Ticket;
  work: LineWork;
  onReopen: (line: TicketLine) => void;
};

/** What was ordered, how far it is, and what it costs. */
export function TicketServices({
  ticket,
  work,
  onReopen,
}: TicketServicesProps) {
  const { lines, totalIdr } = ticket;
  const { state, save, canChange, blockedReason, reopenedLine } = work;
  const saved = state.step === "idle" ? state.saved : null;
  const savedLine = lines.find(({ id }) => id === saved?.lineId);

  const savedMessage =
    saved && savedLine
      ? t("Saved: {change}.", {
          change: describeChange[saved.change](savedLine.label),
        })
      : null;

  return (
    // Without a place for the focus, because whatever takes a button away here
    // is explained at the top.
    <section
      aria-label={t("Services")}
      className="@container flex flex-col soft-card px-4 @2xl:px-6"
    >
      <h2 className="sr-only">{t("Services")}</h2>
      <ul className="mt-2 @2xl:mt-0">
        {lines.map((line) => (
          <LineProgress
            key={line.id}
            line={line}
            canChange={canChange}
            blockedReasonId={blockedReason === null ? null : BLOCKED_REASON_ID}
            status={
              reopenedLine?.id === line.id ? null : (
                <LineOutcome work={work} lineId={line.id} />
              )
            }
            onReopen={() => onReopen(line)}
            onChange={save}
          />
        ))}
      </ul>
      {listAdjustments(ticket).map((adjustment) => (
        <AmountRow
          key={adjustment.kind}
          label={describeAdjustment(adjustment)}
          amountIdr={adjustment.amountIdr}
          canChange={canChange}
          className="border-b font-semibold"
        />
      ))}
      <AmountRow
        label={t("Total")}
        amountIdr={totalIdr}
        canChange={canChange}
        className="text-lg font-bold *:last:text-xl"
      />
      {canChange ? (
        <p
          id={BLOCKED_REASON_ID}
          role="status"
          className="text-sm text-muted-foreground not-empty:border-t not-empty:py-3"
        >
          {blockedReason ?? savedMessage}
        </p>
      ) : null}
    </section>
  );
}

type AmountRowProps = {
  label: string;
  amountIdr: number;
  /** Whether the services above it have a button. */
  canChange: boolean;
  className: string;
};

/** An amount below those of the services. */
function AmountRow({ label, amountIdr, canChange, className }: AmountRowProps) {
  return (
    <p
      className={cn(
        "grid min-h-16 items-center gap-x-4 py-3",
        SERVICE_COLUMNS[canChange ? "withButton" : "plain"],
        className,
      )}
    >
      <span className="min-w-0 break-words @2xl:col-span-3">{label}</span>
      <span
        className={cn(
          "justify-self-end whitespace-nowrap tabular-nums",
          canChange && "@xs:col-span-2 @2xl:col-span-1",
        )}
      >
        {formatRupiah(amountIdr)}
      </span>
    </p>
  );
}

type OutcomeUnknownProps = {
  isChecking: boolean;
  onCheckAgain: () => void;
};

function OutcomeUnknown({ isChecking, onCheckAgain }: OutcomeUnknownProps) {
  const alertRef = useRef<HTMLDivElement>(null);

  // Once the outcome is known this disappears, and would take the keyboard
  // focus with it. The service's next step is the best place to continue.
  useLayoutEffect(() => {
    const alert = alertRef.current;

    return () => {
      if (alert?.contains(document.activeElement)) {
        alert
          .closest("[data-outcome-area]")
          ?.querySelector<HTMLElement>("[data-next-focus]")
          ?.focus();
      }
    };
  }, []);

  return (
    <Alert ref={alertRef} variant="destructive">
      <AlertTitle>{t("Outcome unknown")}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        <p>{t("This change may or may not have been saved.")}</p>
        <Button
          variant="outline"
          focusableWhenDisabled
          disabled={isChecking}
          onClick={onCheckAgain}
        >
          {isChecking ? t("Checking…") : t("Check again")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

function ProgressNoticeAlert({ notice }: { notice: ChangeNotice }) {
  if (notice.kind === "not-saved") {
    return (
      <Alert className="bg-background">
        <AlertTitle>{t("The change was not saved")}</AlertTitle>
        <AlertDescription>
          {t(
            "Try again. If the first attempt still arrives, it won't count twice.",
          )}
        </AlertDescription>
      </Alert>
    );
  }

  if (notice.code === "LINE_CHANGED") {
    return (
      <Alert className="bg-background">
        <AlertTitle>{t("This service had already changed")}</AlertTitle>
        <AlertDescription>
          {t(
            "Your change was not saved. Check the service and the history before going on.",
          )}
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert variant="destructive">
      <AlertTitle>{t("The change was not saved")}</AlertTitle>
      <AlertDescription>{notice.message}</AlertDescription>
    </Alert>
  );
}
