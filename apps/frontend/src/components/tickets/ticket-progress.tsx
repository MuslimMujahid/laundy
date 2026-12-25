import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useLayoutEffect, useRef } from "react";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import {
  useTicketChange,
  type ChangeNotice,
  type TicketChangeState,
} from "@/lib/hooks/use-ticket-change";
import type {
  LineChangeRequest,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import { useChangeLineProgress } from "@/lib/services/api/tickets/tickets.queries";
import { formatShopTime } from "@/lib/utils/shop-time";
import { LineProgress } from "./line-progress";
import { CHANGE_LABELS, STATUS_LABELS } from "./progress-labels";

const BLOCKED_REASON_ID = "progress-blocked-reason";

type TicketProgressProps = {
  ticket: Ticket;
  membershipId: string;
  canChange: boolean;
  /** Whether this page may have just cancelled the order. */
  isCancelUncertain: boolean;
};

function getBlockedReason(
  { step }: TicketChangeState<LineChangeRequest>,
  isOnline: boolean,
): string | null {
  if (step === "saving") {
    return "Saving…";
  }

  if (step === "unknown") {
    return "You can change services again once the last change has been checked.";
  }

  return isOnline
    ? null
    : "Disconnected. Nothing can be changed until the connection is back.";
}

/** Each service with its progress, and the next step for processing staff. */
export function TicketProgress({
  ticket,
  membershipId,
  canChange,
  isCancelUncertain,
}: TicketProgressProps) {
  const { mutateAsync: changeLineProgress } = useChangeLineProgress();

  const { state, save, checkAgain } = useTicketChange<LineChangeRequest>({
    ticket,
    membershipId,
    send: changeLineProgress,
  });

  const isOnline = useIsOnline();

  const blockedReason =
    getBlockedReason(state, isOnline) ??
    (isCancelUncertain
      ? "This order may have just been cancelled. Don't work on it until that has been checked."
      : null);

  const since =
    ticket.cancellation?.cancelledAt ??
    ticket.collection?.collectedAt ??
    ticket.readyAt;

  const saved = state.step === "idle" ? state.saved : null;
  const savedLine = ticket.lines.find(({ id }) => id === saved?.lineId);

  const savedMessage =
    saved && savedLine
      ? `Saved: ${CHANGE_LABELS[saved.change]} ${savedLine.label}.`
      : null;

  function getStatus(lineId: string) {
    if (state.step === "unknown" && state.change.lineId === lineId) {
      return (
        <OutcomeUnknown
          isChecking={state.isChecking}
          onCheckAgain={checkAgain}
        />
      );
    }

    return state.step === "stopped" && state.change.lineId === lineId ? (
      <ProgressNoticeAlert notice={state.notice} />
    ) : null;
  }

  return (
    <section aria-labelledby="progress-heading" className="flex flex-col gap-2">
      <h2 id="progress-heading" className="text-lg font-medium">
        Services
      </h2>
      <p>
        <span className="text-muted-foreground">Status: </span>
        <span className="font-medium">{STATUS_LABELS[ticket.status]}</span>
        {since ? (
          <span> since {formatShopTime(since, ticket.timeZone)}</span>
        ) : null}
      </p>
      <ul>
        {ticket.lines.map((line) => (
          <LineProgress
            key={line.id}
            line={line}
            canChange={canChange}
            blockedReasonId={blockedReason === null ? null : BLOCKED_REASON_ID}
            status={getStatus(line.id)}
            onChange={save}
          />
        ))}
      </ul>
      {canChange ? (
        <p
          id={BLOCKED_REASON_ID}
          role="status"
          className="text-sm text-muted-foreground"
        >
          {blockedReason ?? savedMessage}
        </p>
      ) : null}
    </section>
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
          .closest("li")
          ?.querySelector<HTMLElement>("[data-next-focus]")
          ?.focus();
      }
    };
  }, []);

  return (
    <Alert ref={alertRef} variant="destructive">
      <AlertTitle>Outcome unknown</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        <p>This change may or may not have been saved.</p>
        <Button
          variant="outline"
          size="sm"
          focusableWhenDisabled
          disabled={isChecking}
          onClick={onCheckAgain}
        >
          {isChecking ? "Checking…" : "Check again"}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

function ProgressNoticeAlert({ notice }: { notice: ChangeNotice }) {
  if (notice.kind === "not-saved") {
    return (
      <Alert>
        <AlertTitle>The change was not saved</AlertTitle>
        <AlertDescription>
          Try again. If the first attempt still arrives, it won&apos;t count
          twice.
        </AlertDescription>
      </Alert>
    );
  }

  if (notice.code === "LINE_CHANGED") {
    return (
      <Alert>
        <AlertTitle>This service had already changed</AlertTitle>
        <AlertDescription>
          Your change was not saved. Check the service and the history before
          going on.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert variant="destructive">
      <AlertTitle>The change was not saved</AlertTitle>
      <AlertDescription>{notice.message}</AlertDescription>
    </Alert>
  );
}
