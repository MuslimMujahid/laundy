import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { useTicketChange } from "@/lib/hooks/use-ticket-change";
import type {
  Hold,
  HoldKind,
  OpenHoldVariables,
  ResolveHoldVariables,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import {
  useOpenHold,
  useResolveHold,
} from "@/lib/services/api/tickets/tickets.queries";
import { formatShopTime } from "@/lib/utils/shop-time";
import { ChangeOutcome } from "./change-outcome";
import { PutOnHoldForm, SettleHoldForm } from "./hold-forms";
import { HOLD_LABELS } from "./hold-labels";
import { singlePress } from "./single-press";
import { TicketSection } from "./ticket-section";

const HOLD_KINDS: HoldKind[] = ["lost_ticket", "dispute"];

/** The form for a new hold. Every other form is known by its hold. */
const NEW_HOLD = "new";

type OpenForm = {
  id: string;
  /** What had been saved when it was opened. */
  after: HoldChange | null;
};

type TicketHoldsProps = {
  ticket: Ticket;
  change: HoldChanger;
  /** Whether this person may put tickets on hold here. */
  canHold: boolean;
  /** Whether this person settles holds here. */
  canSettle: boolean;
};

/** Without `holdId` this opens a hold, and with it that hold is settled. */
export type HoldChange =
  | (Pick<OpenHoldVariables, "kind" | "reason"> & { holdId?: undefined })
  | Pick<ResolveHoldVariables, "holdId" | "note" | "proof">;

type HoldChanger = ReturnType<typeof useHoldChange>;

/** Kept by the page, because an unknown hold also stops the collection. */
export function useHoldChange(ticket: Ticket, membershipId: string) {
  const { mutateAsync: openHold } = useOpenHold();
  const { mutateAsync: resolveHold } = useResolveHold();

  return useTicketChange<HoldChange>({
    ticket,
    membershipId,
    send: (change) =>
      change.holdId === undefined ? openHold(change) : resolveHold(change),
  });
}

/** What stops the handover of this ticket, and how the owner settles it. */
export function TicketHolds({
  ticket,
  change: { state, save, checkAgain },
  canHold,
  canSettle,
}: TicketHoldsProps) {
  const isOnline = useIsOnline();
  const [form, setForm] = useState<OpenForm | null>(null);
  const saved = state.step === "idle" ? state.saved : null;

  // Closes only once this page's own change went through. A colleague's change
  // must not throw away what is being typed.
  const openForm = saved !== null && saved !== form?.after ? null : form?.id;

  const setOpenForm = (id: string | null) =>
    setForm(id === null ? null : { id, after: saved });

  const openHolds = ticket.holds.filter(({ resolution }) => !resolution);

  const freeKinds = HOLD_KINDS.filter(
    (kind) => !openHolds.some((hold) => hold.kind === kind),
  );

  const canAdd = canHold && !ticket.collection && freeKinds.length > 0;

  if (openHolds.length === 0 && !canAdd && state.step === "idle") {
    return null;
  }

  const freeLabel = state.step === "unknown" ? "Not known yet" : "Not on hold";
  const blockedReason = getBlockedReason(state.step, isOnline);
  const isChanging = canAdd || (canSettle && openHolds.length > 0);

  return (
    <TicketSection title="Hold">
      <p aria-live="polite">
        <span className="text-muted-foreground">Status: </span>
        <span className="font-medium">
          {openHolds.length > 0 ? "On hold" : freeLabel}
        </span>
      </p>
      {openHolds.length === 0 ? null : (
        <Alert variant="destructive">
          <AlertTitle>Don&apos;t hand over the laundry</AlertTitle>
          <AlertDescription>
            {canSettle
              ? "It stays in the shop until you have settled every hold below."
              : "It stays in the shop until the owner has settled this at the shop."}
          </AlertDescription>
        </Alert>
      )}
      {openHolds.length > 0 ? (
        <ul className="flex flex-col gap-5">
          {openHolds.map((hold) => (
            <OpenHold
              key={hold.actionId}
              hold={hold}
              ticket={ticket}
              canSettle={canSettle}
              isSettling={openForm === hold.actionId}
              blockedReason={blockedReason}
              onSettlingChange={(isSettling) =>
                setOpenForm(isSettling ? hold.actionId : null)
              }
              onSettle={(resolution) =>
                save({ ...resolution, holdId: hold.actionId })
              }
            />
          ))}
        </ul>
      ) : null}
      <ChangeOutcome
        state={state}
        unknown={{
          title: "Outcome unknown. Don't hand over the laundry yet",
          advice: "This change to the hold may or may not have been saved.",
        }}
        onCheckAgain={checkAgain}
      />
      {canAdd && openForm === NEW_HOLD ? (
        <PutOnHoldForm
          kinds={freeKinds}
          blockedReason={blockedReason}
          onCancel={() => setOpenForm(null)}
          onSubmit={save}
        />
      ) : null}
      {canAdd && !openForm ? (
        <Button
          variant="outline"
          className="self-start"
          focusableWhenDisabled
          disabled={blockedReason !== null}
          aria-describedby="hold-blocked-reason"
          {...singlePress(() => setOpenForm(NEW_HOLD))}
        >
          {openHolds.length > 0 ? "Add another hold" : "Put on hold"}
        </Button>
      ) : null}
      {isChanging ? (
        <p
          id="hold-blocked-reason"
          role="status"
          className="text-sm text-muted-foreground"
        >
          {blockedReason}
        </p>
      ) : null}
    </TicketSection>
  );
}

function getBlockedReason(step: string, isOnline: boolean): string | null {
  if (step === "saving") {
    return "Saving…";
  }

  if (step === "unknown") {
    return "You can change holds again once the last change has been checked.";
  }

  return isOnline
    ? null
    : "Disconnected. Nothing can be changed until the connection is back.";
}

type OpenHoldProps = {
  hold: Hold;
  ticket: Ticket;
  canSettle: boolean;
  isSettling: boolean;
  blockedReason: string | null;
  onSettlingChange: (isSettling: boolean) => void;
  onSettle: Parameters<typeof SettleHoldForm>[0]["onSubmit"];
};

function OpenHold({
  hold,
  ticket,
  canSettle,
  isSettling,
  blockedReason,
  onSettlingChange,
  onSettle,
}: OpenHoldProps) {
  const label = HOLD_LABELS[hold.kind];

  return (
    <li className="flex flex-col gap-3">
      <div>
        <p className="font-medium">{label}</p>
        <p className="break-words">{hold.reason}</p>
        <p className="text-sm text-muted-foreground">
          {hold.staffName}, {formatShopTime(hold.openedAt, ticket.timeZone)}
        </p>
      </div>
      {canSettle && isSettling ? (
        <SettleHoldForm
          hold={hold}
          ticket={ticket}
          blockedReason={blockedReason}
          onCancel={() => onSettlingChange(false)}
          onSubmit={onSettle}
        />
      ) : null}
      {canSettle && !isSettling ? (
        <Button
          className="self-start"
          focusableWhenDisabled
          disabled={blockedReason !== null}
          aria-label={`Settle: ${label}`}
          aria-describedby="hold-blocked-reason"
          {...singlePress(() => onSettlingChange(true))}
        >
          Settle
        </Button>
      ) : null}
    </li>
  );
}
