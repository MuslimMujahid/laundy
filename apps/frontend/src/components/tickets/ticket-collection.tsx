import { useLayoutEffect, useRef, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Link } from "@tanstack/react-router";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import {
  useOneTimeAction,
  type OneTimeActionOutcome,
} from "@/lib/hooks/use-one-time-action";
import { t } from "@/lib/i18n";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { useConfirmCollection } from "@/lib/services/api/tickets/tickets.queries";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { singlePress } from "@/components/forms/single-press";
import type { CounterWork } from "./ticket-payment";
import { TicketSection } from "./ticket-section";
import { BandButtons, StepBand } from "./work-card";

const BLOCKED_REASON_ID = "collection-blocked-reason";

/** Changes whenever a hold is opened or settled. */
function toHoldState({ holds }: Ticket): string {
  return holds
    .map(({ actionId, resolution }) => `${actionId}:${resolution?.actionId}`)
    .join();
}

export type CollectionWork = ReturnType<typeof useCollection>;

/** Kept by the page, because a collection also decides what comes next. */
export function useCollection(
  { ticket, shopId, membershipId, isActive }: CounterWork,
  /** Whether this page sent a change to a hold that may or may not be saved. */
  isHoldUncertain: boolean,
) {
  const { id: ticketId, collection, lines, payment, holds } = ticket;
  const { mutateAsync: confirmCollection } = useConfirmCollection();

  // Staff compare again after any hold, which can change what to compare.
  const holdState = toHoldState(ticket);
  const [confirmingFor, setConfirmingFor] = useState<string | null>(null);
  const [wasCancelled, setWasCancelled] = useState(false);

  const { state, run, checkAgain } = useOneTimeAction({
    action: "collection",
    shopId,
    ticket,
    isActive,
    recordedId: collection?.actionId ?? null,
    send: (actionId) => confirmCollection({ ticketId, actionId, membershipId }),
  });

  const outcome = state.step === "ready" ? state.outcome : null;

  // Also true if the ticket couldn't be loaded again to show the collection.
  const isCollected = collection !== null || outcome?.kind === "someone-else";

  const isOnHold = holds.some(({ resolution }) => !resolution);

  const isAllowed =
    isActive &&
    !isCollected &&
    !ticket.cancellation &&
    !ticket.recovery &&
    !isOnHold &&
    !isHoldUncertain &&
    payment !== null &&
    lines.every(({ progress }) => progress === "ready");

  return {
    outcome,
    state,
    checkAgain,
    isCollected,
    isUnknown: !isCollected && state.step === "unknown",
    isStopped: isOnHold || isHoldUncertain,
    /** Whether everything that comes before a collection is done. */
    isAllowed,
    isAsking:
      isAllowed && confirmingFor === holdState && state.step !== "unknown",
    /** Whether staff left the comparison. Its button gets the focus back. */
    wasCancelled,
    ask: () => {
      setWasCancelled(false);
      setConfirmingFor(holdState);
    },
    cancel: () => {
      setWasCancelled(true);
      setConfirmingFor(null);
    },
    /** Closes the comparison for something else, unless it was confirmed. */
    close: () => {
      if (state.step !== "sending") {
        setWasCancelled(false);
        setConfirmingFor(null);
      }
    },
    confirm: () => void run().then(() => setConfirmingFor(null)),
  };
}

type TicketCollectionProps = {
  ticket: Ticket;
  collection: CollectionWork;
};

/** The comparison before a collection, and what became of it. */
export function TicketCollection({
  ticket,
  collection,
}: TicketCollectionProps) {
  const { outcome, state, isCollected, isUnknown, isAsking } = collection;

  if (ticket.cancellation || ticket.recovery) {
    return null;
  }

  const content = () => {
    if (isCollected) {
      return outcome ? <CollectedNotice outcome={outcome} /> : null;
    }

    if (isUnknown) {
      return (
        <OutcomeUnknown
          title={t("Outcome unknown. Don't hand over the laundry yet")}
          isChecking={state.step === "unknown" && state.isChecking}
          onCheckAgain={collection.checkAgain}
        >
          {t("This collection may or may not have been recorded.")}
        </OutcomeUnknown>
      );
    }

    const notice = outcome ? (
      <NotCollectedNotice
        outcome={outcome}
        canTryAgain={!collection.isStopped}
      />
    ) : null;

    return notice || isAsking ? (
      <>
        {notice}
        {isAsking ? (
          <CollectionCheck ticket={ticket} collection={collection} />
        ) : null}
      </>
    ) : null;
  };

  const shown = content();

  return shown ? (
    <TicketSection title={t("Collection")} isTitleHidden>
      {shown}
    </TicketSection>
  ) : null;
}

/** What to do with the laundry, depending on whose request was recorded. */
function CollectedNotice({ outcome }: { outcome: OneTimeActionOutcome }) {
  switch (outcome.kind) {
    case "accepted":
      return (
        <StepBand
          role="alert"
          title={t("Hand over the laundry now")}
          detail={t("Give the customer everything on this ticket.")}
        >
          <Link to="/" className={buttonVariants({ variant: "tag" })}>
            {t("New ticket")}
          </Link>
        </StepBand>
      );
    case "found":
      return (
        <Alert className="rounded-none border-t">
          <AlertTitle>{t("This collection had been recorded")}</AlertTitle>
          <AlertDescription>
            {t(
              "If the laundry is still here, hand it over now. If the customer already has it, there is nothing left to do.",
            )}
          </AlertDescription>
        </Alert>
      );
    case "someone-else":
      return (
        <Alert variant="destructive" className="rounded-none">
          <AlertTitle>{t("Don't hand anything over")}</AlertTitle>
          <AlertDescription>
            {t(
              "This ticket had already been collected. Your confirmation was not recorded.",
            )}
          </AlertDescription>
        </Alert>
      );
    default:
      return null;
  }
}

function CollectionCheck({
  ticket: { reference, holds },
  collection: { state, cancel, confirm },
}: TicketCollectionProps) {
  const isOnline = useIsOnline();
  const isSending = state.step === "sending";
  const checkboxRef = useRef<HTMLElement>(null);
  const [hasCompared, setHasCompared] = useState(false);

  // The newest first. Such a customer has no ticket to compare with.
  const acceptedProof = holds.find(
    ({ kind }) => kind === "lost_ticket",
  )?.resolution;

  const missingCheck = hasCompared ? null : t("Tick the box to continue.");

  const blockedReason = isOnline
    ? missingCheck
    : t(
        "Disconnected. No collection can be confirmed until the connection is back. Don't hand over the laundry yet.",
      );

  // The checkbox ignores `autoFocus`.
  useLayoutEffect(() => checkboxRef.current?.focus(), []);

  return (
    <div
      role="group"
      aria-labelledby="collection-question"
      className="surface-primary flex flex-col gap-5 px-4 py-5 @2xl:px-6 @2xl:py-6"
    >
      <div>
        <p id="collection-question" className="text-xl font-bold @2xl:text-2xl">
          {t("Is this the right laundry?")}
        </p>
        <p id="collection-warning" className="mt-2 text-on-primary-soft">
          {t("A confirmed collection can't be undone.")}{" "}
          {acceptedProof
            ? null
            : t(
                "If the customer has lost their ticket, cancel and put it on hold instead.",
              )}
        </p>
      </div>
      {acceptedProof ? (
        <div className="rounded-lg bg-primary-light p-4">
          <p className="font-semibold">
            {t(
              "The customer has lost their ticket. {name} accepted this proof:",
              { name: acceptedProof.staffName },
            )}
          </p>
          <p className="mt-1 break-words">{acceptedProof.note}</p>
        </div>
      ) : null}
      <Field orientation="horizontal">
        <Checkbox
          id="collection-compared"
          className="border-white bg-transparent data-checked:border-tag data-checked:bg-tag data-checked:text-foreground"
          aria-describedby="collection-warning"
          ref={checkboxRef}
          checked={hasCompared}
          disabled={isSending}
          onCheckedChange={setHasCompared}
        />
        <FieldLabel htmlFor="collection-compared">
          {acceptedProof
            ? t(
                "{reference} is on the label of every bag, and this is the customer whose proof was accepted",
                { reference },
              )
            : t(
                "{reference} is on the customer's ticket and on the label of every bag",
                { reference },
              )}
        </FieldLabel>
      </Field>
      <div className="flex flex-col gap-4 @2xl:flex-row @2xl:items-center @2xl:gap-5">
        <BandButtons>
          <Button
            variant="on-primary"
            focusableWhenDisabled
            disabled={isSending}
            {...singlePress(cancel)}
          >
            {t("Cancel")}
          </Button>
          <Button
            variant="tag"
            focusableWhenDisabled
            disabled={isSending || blockedReason !== null}
            aria-describedby={BLOCKED_REASON_ID}
            {...singlePress(confirm)}
          >
            {t("Confirm collection")}
          </Button>
        </BandButtons>
        <p
          id={BLOCKED_REASON_ID}
          role="status"
          className="text-on-primary-soft"
        >
          {isSending ? t("Saving…") : blockedReason}
        </p>
      </div>
    </div>
  );
}

type NotCollectedNoticeProps = {
  outcome: OneTimeActionOutcome;
  canTryAgain: boolean;
};

function NotCollectedNotice({ outcome, canTryAgain }: NotCollectedNoticeProps) {
  const advice = canTryAgain
    ? t(
        "Confirm it again. If the first attempt still arrives, it won't count twice.",
      )
    : null;

  return (
    <Alert variant="destructive" className="rounded-none">
      <AlertTitle>
        {t("The collection was not recorded. Don't hand over the laundry yet")}
      </AlertTitle>
      <AlertDescription>
        {outcome.kind === "refused" ? outcome.message : advice}
      </AlertDescription>
    </Alert>
  );
}
