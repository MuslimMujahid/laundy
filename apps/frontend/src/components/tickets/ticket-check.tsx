import { useState } from "react";
import { singlePress } from "@/components/forms/single-press";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { useOpenForm } from "@/lib/hooks/use-open-form";
import { useTicketChange } from "@/lib/hooks/use-ticket-change";
import type {
  CheckTicketVariables,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import { useCheckTicket } from "@/lib/services/api/tickets/tickets.queries";
import { formatShopTime } from "@/lib/utils/shop-time";
import { ChangeOutcome } from "./change-outcome";
import { CheckForm } from "./check-form";
import { CHECK_LABELS } from "./check-labels";
import { TicketSection } from "./ticket-section";

const BLOCKED_REASON_ID = "check-blocked-reason";
const CHECK_FORM = "check";

type TicketCheckProps = {
  ticket: Ticket;
  change: ReturnType<typeof useCheckChange>;
  /** Whether this person checks orders here. */
  canCheck: boolean;
  /** Whether this shop's orders are checked in this app. */
  isWebOnly: boolean;
};

export function useCheckChange(ticket: Ticket, membershipId: string) {
  const { mutateAsync: checkTicket } = useCheckTicket();

  return useTicketChange<Pick<CheckTicketVariables, "result">>({
    ticket,
    membershipId,
    send: checkTicket,
  });
}

/**
 * For a ticket that came back from a backup: stops everyone, and lets an owner
 * say what became of it since. Stays on this page once that is done.
 */
export function TicketCheck({
  ticket: { recovery, checks, timeZone },
  ticket,
  change: { state, save, checkAgain },
  canCheck,
  isWebOnly,
}: TicketCheckProps) {
  const isOnline = useIsOnline();
  const [wasUnchecked] = useState(recovery !== null);
  const saved = state.step === "idle" ? state.saved : null;
  const { openForm, setOpenForm } = useOpenForm(saved);

  if (!recovery && !wasUnchecked) {
    return null;
  }

  const outcome = (
    <ChangeOutcome
      state={state}
      unknown={{
        title: "Outcome unknown",
        advice:
          "This check may or may not have been saved. Don't take money or hand anything over yet.",
      }}
      onCheckAgain={checkAgain}
      canTryAgain={recovery !== null}
    />
  );

  if (!recovery) {
    const [check] = checks;

    return (
      <TicketSection title="Check after the backup">
        {outcome}
        {check ? (
          <p role="status">
            {CHECK_LABELS[check.result]}. Checked by {check.staffName},{" "}
            {formatShopTime(check.checkedAt, timeZone)}.
          </p>
        ) : null}
      </TicketSection>
    );
  }

  const blockedReason = getBlockedReason(state.step, isOnline);

  return (
    <TicketSection title="Check after the backup">
      <Alert variant="destructive">
        <AlertTitle>Don&apos;t hand this over or take money yet</AlertTitle>
        <AlertDescription>
          <p>
            This order came back from a backup of{" "}
            {formatShopTime(recovery.recordsUntil, timeZone)}. It may have been
            finished, paid or picked up since.
          </p>
          <p>{getNextStep({ canCheck, isWebOnly })}</p>
        </AlertDescription>
      </Alert>
      {outcome}
      {canCheck && openForm ? (
        <CheckForm
          ticket={ticket}
          blockedReason={blockedReason}
          blockedReasonId={BLOCKED_REASON_ID}
          onCancel={() => setOpenForm(null)}
          onSubmit={save}
        />
      ) : null}
      {canCheck && !openForm ? (
        <Button
          className="self-start"
          focusableWhenDisabled
          disabled={blockedReason !== null}
          aria-describedby={BLOCKED_REASON_ID}
          {...singlePress(() => setOpenForm(CHECK_FORM))}
        >
          Check this order
        </Button>
      ) : null}
      {canCheck ? (
        <p
          id={BLOCKED_REASON_ID}
          role="status"
          className="text-sm text-muted-foreground"
        >
          {blockedReason}
        </p>
      ) : null}
    </TicketSection>
  );
}

function getNextStep({
  canCheck,
  isWebOnly,
}: Pick<TicketCheckProps, "canCheck" | "isWebOnly">): string {
  if (!isWebOnly) {
    return "Orders are checked on this shop's designated phone.";
  }

  return canCheck
    ? "Find out what happened, then record it here."
    : "An owner has to check it at the shop first.";
}

function getBlockedReason(step: string, isOnline: boolean): string | null {
  if (step === "saving") {
    return "Saving…";
  }

  if (step === "unknown") {
    return "You can check this order again once the last attempt has been looked up.";
  }

  return isOnline
    ? null
    : "Disconnected. Nothing can be changed until the connection is back.";
}
