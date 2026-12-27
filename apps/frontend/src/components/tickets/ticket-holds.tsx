import { TriangleAlertIcon } from "lucide-react";
import { singlePress } from "@/components/forms/single-press";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { useOpenForm } from "@/lib/hooks/use-open-form";
import { useTicketChange } from "@/lib/hooks/use-ticket-change";
import { t } from "@/lib/i18n";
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
import { describeStaffMoment } from "@/lib/utils/shop-time";
import { getBlockedReason } from "./blocked-reason";
import { ChangeOutcome } from "./change-outcome";
import { PutOnHoldForm, SettleHoldForm } from "./hold-forms";
import { HOLD_LABELS } from "./hold-labels";
import { TicketSection } from "./ticket-section";
import { findOpenTrip } from "./trips";
import { WorkPart } from "./work-card";

const BLOCKED_REASON_ID = "hold-blocked-reason";

const HOLD_KINDS: HoldKind[] = ["lost_ticket", "dispute"];

/** The form for a new hold. Every other form is known by its hold. */
export const NEW_HOLD = "new";

/** Without `holdId` this opens a hold, and with it that hold is settled. */
export type HoldChange =
  | (Pick<OpenHoldVariables, "kind" | "reason"> & { holdId?: undefined })
  | Pick<ResolveHoldVariables, "holdId" | "note" | "proof">;

type HoldWorkOptions = {
  ticket: Ticket;
  membershipId: string;
  /** Whether this person may put tickets on hold here. */
  canHold: boolean;
  /** Whether this person settles holds here. */
  canSettle: boolean;
};

export type HoldWork = ReturnType<typeof useHoldWork>;

/** Kept by the page, because an unknown hold also stops the collection. */
export function useHoldWork({
  ticket,
  membershipId,
  canHold,
  canSettle,
}: HoldWorkOptions) {
  const { mutateAsync: openHold } = useOpenHold();
  const { mutateAsync: resolveHold } = useResolveHold();
  const isOnline = useIsOnline();

  const { state, save, checkAgain } = useTicketChange<HoldChange>({
    ticket,
    membershipId,
    send: (change) =>
      change.holdId === undefined ? openHold(change) : resolveHold(change),
  });

  const saved = state.step === "idle" ? state.saved : null;
  const { openForm, closedForm, setOpenForm } = useOpenForm(saved);

  // A cancelled order is never handed over, so its holds no longer matter.
  const openHolds = ticket.cancellation
    ? []
    : ticket.holds.filter(({ resolution }) => !resolution);

  const freeKinds = HOLD_KINDS.filter(
    (kind) => !openHolds.some((hold) => hold.kind === kind),
  );

  const canAdd =
    canHold &&
    !ticket.collection &&
    !ticket.cancellation &&
    freeKinds.length > 0;

  return {
    state,
    save,
    checkAgain,
    openHolds,
    freeKinds,
    canAdd,
    canSettle,
    isAdding: canAdd && openForm === NEW_HOLD,
    /** The hold whose form is open. */
    settling: canSettle
      ? openHolds.find(({ actionId }) => actionId === openForm)
      : undefined,
    closedForm,
    setOpenForm,
    /** Whether a change was sent, but not yet known to be saved or refused. */
    isUncertain: state.step === "saving" || state.step === "unknown",
    blockedReason: getBlockedReason(
      state.step,
      isOnline,
      t("You can change holds again once the last change has been checked."),
    ),
  };
}

type TicketHoldsProps = {
  ticket: Ticket;
  work: HoldWork;
  now: number;
};

/** What stops the handover of this ticket, and how the owner settles it. */
export function TicketHolds({ ticket, work, now }: TicketHoldsProps) {
  const { state, save, openHolds, canSettle, isAdding, settling } = work;
  const openTrip = findOpenTrip(ticket);
  const shownHolds = openHolds.filter((hold) => hold !== settling);

  if (
    ticket.cancellation ||
    (openHolds.length === 0 && !isAdding && state.step === "idle")
  ) {
    return null;
  }

  const onCancel = () => work.setOpenForm(null);
  const frame = { blockedReason: work.blockedReason, onCancel };

  return (
    <TicketSection title={t("Hold")} isTitleHidden>
      {shownHolds.length > 0 ? (
        <div className="flex flex-col gap-4 bg-destructive-soft px-4 py-5 @2xl:px-6">
          <div role="alert">
            <p className="text-xl font-bold">
              {openTrip
                ? t("Call {name}, who has the laundry", {
                    name: openTrip.courierName,
                  })
                : t("Don't hand over the laundry")}
            </p>
            <p className="mt-1">
              {openTrip
                ? t(
                    "How the trip ended can be recorded once every hold below is settled.",
                  )
                : canSettle
                  ? t(
                      "It stays in the shop until you have settled every hold below.",
                    )
                  : t(
                      "It stays in the shop until the owner has settled this at the shop.",
                    )}
            </p>
          </div>
          <ul className="flex flex-col gap-4">
            {shownHolds.map((hold) => (
              <OpenHold
                key={hold.actionId}
                hold={hold}
                timeZone={ticket.timeZone}
                work={work}
                now={now}
              />
            ))}
          </ul>
          {canSettle ? (
            <p id={BLOCKED_REASON_ID} role="status" className="empty:absolute">
              {work.blockedReason}
            </p>
          ) : null}
        </div>
      ) : null}
      <ChangeOutcome
        state={state}
        unknown={{
          title: t("Outcome unknown. Don't hand over the laundry yet"),
          advice: t("This change to the hold may or may not have been saved."),
        }}
        onCheckAgain={work.checkAgain}
      />
      {settling ? (
        <WorkPart>
          <SettleHoldForm
            key={settling.actionId}
            hold={settling}
            ticket={ticket}
            onSubmit={(resolution) =>
              save({ ...resolution, holdId: settling.actionId })
            }
            {...frame}
          />
        </WorkPart>
      ) : null}
      {isAdding ? (
        <WorkPart>
          <PutOnHoldForm
            reference={ticket.reference}
            kinds={work.freeKinds}
            onSubmit={save}
            {...frame}
          />
        </WorkPart>
      ) : null}
    </TicketSection>
  );
}

type OpenHoldProps = {
  hold: Hold;
  timeZone: string;
  work: HoldWork;
  now: number;
};

function OpenHold({
  hold: { actionId, kind, reason, staffName, openedAt },
  timeZone,
  work: { canSettle, blockedReason, closedForm, setOpenForm },
  now,
}: OpenHoldProps) {
  const label = HOLD_LABELS[kind]();

  return (
    <li className="flex flex-col gap-3 @2xl:flex-row @2xl:items-start @2xl:justify-between @2xl:gap-6">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-lg font-bold text-destructive">
          <TriangleAlertIcon
            aria-hidden="true"
            className="size-5 shrink-0 stroke-[2.25]"
          />
          {label}
        </p>
        <p className="mt-1 break-words">{reason}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {describeStaffMoment(staffName, openedAt, timeZone, now)}
        </p>
      </div>
      {canSettle ? (
        <Button
          focusableWhenDisabled
          autoFocus={closedForm === actionId}
          disabled={blockedReason !== null}
          aria-label={t("Settle: {hold}", { hold: label })}
          aria-describedby={BLOCKED_REASON_ID}
          {...singlePress(() => setOpenForm(actionId))}
        >
          {t("Settle")}
        </Button>
      ) : null}
    </li>
  );
}
