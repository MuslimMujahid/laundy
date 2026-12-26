import { useLayoutEffect, useRef, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import {
  useOneTimeAction,
  type OneTimeActionOutcome,
} from "@/lib/hooks/use-one-time-action";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { useConfirmCollection } from "@/lib/services/api/tickets/tickets.queries";
import { formatRupiah } from "@/lib/utils/pricing";
import { formatShopTime } from "@/lib/utils/shop-time";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { singlePress } from "@/components/forms/single-press";
import type { CounterWorkProps } from "./ticket-payment";
import { TicketSection } from "./ticket-section";

type TicketCollectionProps = CounterWorkProps & {
  /** Whether this page sent a change to a hold that may or may not be saved. */
  isHoldUncertain: boolean;
};

/** Whether the customer has picked everything up, and how staff confirm it. */
export function TicketCollection({
  ticket,
  isCounterStaff,
  shop,
  membershipId,
  isHoldUncertain,
}: TicketCollectionProps) {
  if (ticket.recovery) {
    return (
      <TicketSection title="Collection">
        <CollectionStatus ticket={ticket} isUncertain />
        <p>
          The customer may have the laundry already. Nothing can be handed over
          before an owner has checked the order.
        </p>
      </TicketSection>
    );
  }

  if (isCounterStaff && shop.operatingMode === "web") {
    return (
      <CollectionConfirmer
        ticket={ticket}
        shopId={shop.id}
        membershipId={membershipId}
        isHoldUncertain={isHoldUncertain}
      />
    );
  }

  return (
    <TicketSection title="Collection">
      <CollectionStatus ticket={ticket} />
      {isCounterStaff && !ticket.collection ? (
        <p>Collections are confirmed on this shop&apos;s designated phone.</p>
      ) : null}
    </TicketSection>
  );
}

type CollectionStatusProps = {
  ticket: Ticket;
  /** Whether a collection may exist that the ticket doesn't show. */
  isUncertain?: boolean;
};

function CollectionStatus({
  ticket: { collection, timeZone },
  isUncertain = false,
}: CollectionStatusProps) {
  const waitingLabel = isUncertain ? "Not known yet" : "Not collected";

  return (
    <div>
      <p aria-live="polite">
        <span className="text-muted-foreground">Status: </span>
        <span className="font-medium">
          {collection ? "Collected" : waitingLabel}
        </span>
      </p>
      {collection ? (
        <p className="text-sm text-muted-foreground">
          Confirmed by {collection.staffName},{" "}
          {formatShopTime(collection.collectedAt, timeZone)}
        </p>
      ) : null}
    </div>
  );
}

type CollectionConfirmerProps = Pick<
  TicketCollectionProps,
  "ticket" | "membershipId" | "isHoldUncertain"
> & { shopId: string };

/** Changes whenever a hold is opened or settled. */
function toHoldState({ holds }: Ticket): string {
  return holds
    .map(({ actionId, resolution }) => `${actionId}:${resolution?.actionId}`)
    .join();
}

function CollectionConfirmer({
  ticket,
  shopId,
  membershipId,
  isHoldUncertain,
}: CollectionConfirmerProps) {
  const { id: ticketId, collection } = ticket;
  const { mutateAsync: confirmCollection } = useConfirmCollection();

  // Kept here, above the section, so the section notices when Cancel goes away.
  // Staff compare again after any hold, which can change what to compare.
  const holdState = toHoldState(ticket);
  const [confirmingFor, setConfirmingFor] = useState<string | null>(null);

  const setIsConfirming = (isConfirming: boolean) =>
    setConfirmingFor(isConfirming ? holdState : null);

  const { state, run, checkAgain } = useOneTimeAction({
    action: "collection",
    shopId,
    ticket,
    recordedId: collection?.actionId ?? null,
    send: (actionId) => confirmCollection({ ticketId, actionId, membershipId }),
  });

  const outcome = state.step === "ready" ? state.outcome : null;

  // Also true if the ticket couldn't be loaded again to show the collection.
  const isCollected = collection !== null || outcome?.kind === "someone-else";

  if (isCollected || state.step === "unknown") {
    return (
      <TicketSection title="Collection">
        <CollectionStatus ticket={ticket} isUncertain />
        {isCollected ? <CollectedNotice outcome={outcome} /> : null}
        {state.step === "unknown" && !isCollected ? (
          <OutcomeUnknown
            title="Outcome unknown. Don't hand over the laundry yet"
            isChecking={state.isChecking}
            onCheckAgain={checkAgain}
          >
            This collection may or may not have been recorded.
          </OutcomeUnknown>
        ) : null}
      </TicketSection>
    );
  }

  return (
    <TicketSection title="Collection">
      <CollectionStatus ticket={ticket} />
      <CollectionSteps
        ticket={ticket}
        outcome={outcome}
        isSending={state.step === "sending"}
        isConfirming={confirmingFor === holdState}
        isHoldUncertain={isHoldUncertain}
        onConfirmingChange={setIsConfirming}
        onConfirm={() => void run().then(() => setIsConfirming(false))}
      />
    </TicketSection>
  );
}

/** What to do with the laundry, depending on whose request was recorded. */
function CollectedNotice({
  outcome,
}: {
  outcome: OneTimeActionOutcome | null;
}) {
  switch (outcome?.kind) {
    case "accepted":
      return (
        <Alert>
          <AlertTitle>Hand over the laundry now</AlertTitle>
          <AlertDescription>
            Give the customer everything on this ticket.
          </AlertDescription>
        </Alert>
      );
    case "found":
      return (
        <Alert>
          <AlertTitle>This collection had been recorded</AlertTitle>
          <AlertDescription>
            If the laundry is still here, hand it over now. If the customer
            already has it, there is nothing left to do.
          </AlertDescription>
        </Alert>
      );
    case "someone-else":
      return (
        <Alert variant="destructive">
          <AlertTitle>Don&apos;t hand anything over</AlertTitle>
          <AlertDescription>
            This ticket had already been collected. Your confirmation was not
            recorded.
          </AlertDescription>
        </Alert>
      );
    default:
      return null;
  }
}

type CollectionStepsProps = {
  ticket: Ticket;
  outcome: OneTimeActionOutcome | null;
  isSending: boolean;
  isConfirming: boolean;
  isHoldUncertain: boolean;
  onConfirmingChange: (isConfirming: boolean) => void;
  onConfirm: () => void;
};

/** What is still missing before a collection, then the confirmation itself. */
function CollectionSteps({
  ticket,
  outcome,
  isSending,
  isConfirming,
  isHoldUncertain,
  onConfirmingChange,
  onConfirm,
}: CollectionStepsProps) {
  const { lines, payment, totalIdr, holds } = ticket;
  const isOnline = useIsOnline();

  const unfinished = lines
    .filter(({ progress }) => progress !== "ready")
    .map(({ label }) => label);

  const isOnHold = holds.some(({ resolution }) => !resolution);

  const notice = outcome ? (
    <NotCollectedNotice
      outcome={outcome}
      canTryAgain={!isOnHold && !isHoldUncertain}
    />
  ) : null;

  if (isHoldUncertain && !isOnHold) {
    return (
      <>
        {notice}
        <p>
          A hold on this ticket may have just been changed. Don&apos;t hand over
          the laundry until that has been checked.
        </p>
      </>
    );
  }

  if (isOnHold) {
    return (
      <>
        {notice}
        <p>
          This ticket is on hold. Nothing can be handed over until the owner has
          settled it at the shop.
        </p>
      </>
    );
  }

  if (unfinished.length > 0) {
    return (
      <>
        {notice}
        <p>Not ready yet. Unfinished: {unfinished.join(", ")}.</p>
      </>
    );
  }

  if (!payment) {
    return (
      <>
        {notice}
        <p>
          Hand over the laundry only once the payment of{" "}
          {formatRupiah(totalIdr)} shows as Paid above.
        </p>
      </>
    );
  }

  const disconnected = isOnline
    ? null
    : "Disconnected. No collection can be confirmed until the connection is back. Don't hand over the laundry yet.";

  if (!isConfirming) {
    return (
      <>
        {notice}
        <Button
          className="self-start"
          focusableWhenDisabled
          disabled={disconnected !== null}
          aria-describedby="collection-blocked-reason"
          {...singlePress(() => onConfirmingChange(true))}
        >
          Start collection
        </Button>
        <BlockedReason>{disconnected}</BlockedReason>
      </>
    );
  }

  return (
    <>
      {notice}
      <CollectionCheck
        ticket={ticket}
        isSending={isSending}
        disconnected={disconnected}
        onCancel={() => onConfirmingChange(false)}
        onConfirm={onConfirm}
      />
    </>
  );
}

type CollectionCheckProps = {
  ticket: Ticket;
  isSending: boolean;
  disconnected: string | null;
  onCancel: () => void;
  onConfirm: () => void;
};

function CollectionCheck({
  ticket: { reference, holds },
  isSending,
  disconnected,
  onCancel,
  onConfirm,
}: CollectionCheckProps) {
  const checkboxRef = useRef<HTMLElement>(null);
  const [hasCompared, setHasCompared] = useState(false);

  // The newest first. Such a customer has no ticket to compare with.
  const acceptedProof = holds.find(
    ({ kind }) => kind === "lost_ticket",
  )?.resolution;

  const missingCheck = hasCompared ? null : "Tick the box to continue.";
  const blockedReason = disconnected ?? missingCheck;

  // The checkbox ignores `autoFocus`.
  useLayoutEffect(() => checkboxRef.current?.focus(), []);

  return (
    <div
      role="group"
      aria-labelledby="collection-question"
      className="flex flex-col items-start gap-3"
    >
      <p id="collection-question" className="font-medium">
        Is this the right laundry?
      </p>
      <p id="collection-warning" className="text-sm text-muted-foreground">
        A confirmed collection can&apos;t be undone.{" "}
        {acceptedProof
          ? null
          : "If the customer has lost their ticket, cancel and put it on hold instead."}
      </p>
      {acceptedProof ? (
        <div>
          <p>
            The customer has lost their ticket. {acceptedProof.staffName}{" "}
            accepted this proof:
          </p>
          <p className="break-words">{acceptedProof.note}</p>
        </div>
      ) : null}
      <Field orientation="horizontal">
        <Checkbox
          id="collection-compared"
          aria-describedby="collection-warning"
          ref={checkboxRef}
          checked={hasCompared}
          disabled={isSending}
          onCheckedChange={setHasCompared}
        />
        <FieldLabel htmlFor="collection-compared">
          {acceptedProof
            ? `${reference} is on the label of every bag, and this is the customer whose proof was accepted`
            : `${reference} is on the customer's ticket and on the label of every bag`}
        </FieldLabel>
      </Field>
      <div className="flex gap-2">
        <Button
          variant="outline"
          focusableWhenDisabled
          disabled={isSending}
          {...singlePress(onCancel)}
        >
          Cancel
        </Button>
        <Button
          focusableWhenDisabled
          disabled={isSending || blockedReason !== null}
          aria-describedby="collection-blocked-reason"
          {...singlePress(onConfirm)}
        >
          Confirm collection
        </Button>
      </div>
      <BlockedReason>{isSending ? "Saving…" : blockedReason}</BlockedReason>
    </div>
  );
}

function BlockedReason({ children }: { children: string | null }) {
  return (
    <p
      id="collection-blocked-reason"
      role="status"
      className="text-sm text-muted-foreground"
    >
      {children}
    </p>
  );
}

type NotCollectedNoticeProps = {
  outcome: OneTimeActionOutcome;
  canTryAgain: boolean;
};

function NotCollectedNotice({ outcome, canTryAgain }: NotCollectedNoticeProps) {
  const advice = canTryAgain
    ? "Confirm it again. If the first attempt still arrives, it won't count twice."
    : null;

  return (
    <Alert variant="destructive">
      <AlertTitle>
        The collection was not recorded. Don&apos;t hand over the laundry yet
      </AlertTitle>
      <AlertDescription>
        {outcome.kind === "refused" ? outcome.message : advice}
      </AlertDescription>
    </Alert>
  );
}
