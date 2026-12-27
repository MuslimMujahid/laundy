import { useState } from "react";
import { singlePress } from "@/components/forms/single-press";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { useNow } from "@/lib/hooks/use-now";
import { useOpenForm } from "@/lib/hooks/use-open-form";
import { useTicketChange } from "@/lib/hooks/use-ticket-change";
import { t } from "@/lib/i18n";
import type {
  CheckTicketVariables,
  Ticket,
} from "@/lib/services/api/tickets/tickets.api";
import { useCheckTicket } from "@/lib/services/api/tickets/tickets.queries";
import { describePast, formatShopTime } from "@/lib/utils/shop-time";
import { getBlockedReason } from "./blocked-reason";
import { ChangeOutcome } from "./change-outcome";
import { CheckForm } from "./check-form";
import { CHECK_LABELS } from "./check-labels";
import { TicketSection } from "./ticket-section";
import { WorkPart } from "./work-card";

const BLOCKED_REASON_ID = "check-blocked-reason";
const CHECK_FORM = "check";

export type CheckWork = ReturnType<typeof useCheckWork>;

/** Kept by the page, because the form takes the place of the next step. */
export function useCheckWork(
  ticket: Ticket,
  membershipId: string,
  /** Whether this person checks orders here. */
  canCheck: boolean,
) {
  const { mutateAsync: checkTicket } = useCheckTicket();
  const isOnline = useIsOnline();

  const { state, save, checkAgain } = useTicketChange<
    Pick<CheckTicketVariables, "result">
  >({ ticket, membershipId, send: checkTicket });

  const saved = state.step === "idle" ? state.saved : null;
  const { openForm, closedForm, setOpenForm } = useOpenForm(saved);

  return {
    state,
    save,
    checkAgain,
    canCheck,
    closedForm,
    setOpenForm,
    isFormOpen: canCheck && ticket.recovery !== null && openForm !== null,
    blockedReason: getBlockedReason(
      state.step,
      isOnline,
      t(
        "You can check this order again once the last attempt has been looked up.",
      ),
    ),
  };
}

type TicketCheckProps = {
  ticket: Ticket;
  work: CheckWork;
  /** Whether this shop's orders are checked in this app. */
  isWebOnly: boolean;
};

/**
 * For a ticket that came back from a backup: stops everyone, and lets an owner
 * say what became of it since. Stays on this page once that is done.
 */
export function TicketCheck({
  ticket: { recovery, checks, timeZone },
  ticket,
  work: { state, save, checkAgain, canCheck, blockedReason, ...form },
  isWebOnly,
}: TicketCheckProps) {
  const now = useNow().wall;
  const [wasUnchecked] = useState(recovery !== null);

  if (!recovery && !wasUnchecked) {
    return null;
  }

  const outcome = (
    <ChangeOutcome
      state={state}
      unknown={{
        title: t("Outcome unknown"),
        advice: t(
          "This check may or may not have been saved. Don't take money or hand anything over yet.",
        ),
      }}
      onCheckAgain={checkAgain}
      canTryAgain={recovery !== null}
    />
  );

  if (!recovery) {
    const [check] = checks;

    return (
      <TicketSection title={t("Check after the backup")} isTitleHidden>
        {outcome}
        {check ? (
          <Alert variant="success" role="status" className="rounded-none">
            <AlertTitle>{CHECK_LABELS[check.result]()}</AlertTitle>
            <AlertDescription>
              {t("Checked by {name} {time}.", {
                name: check.staffName,
                time: describePast(check.checkedAt, timeZone, now),
              })}
            </AlertDescription>
          </Alert>
        ) : null}
      </TicketSection>
    );
  }

  return (
    <TicketSection title={t("Check after the backup")} isTitleHidden>
      <Alert variant="destructive" className="rounded-none">
        <AlertTitle>{t("Don't hand this over or take money yet")}</AlertTitle>
        <AlertDescription className="flex flex-col items-start gap-3">
          <p>
            {t(
              "This order came back from a backup of {time}. It may have been finished, paid or picked up since.",
              { time: formatShopTime(recovery.recordsUntil, timeZone) },
            )}{" "}
            {getNextStep({ canCheck, isWebOnly })}
          </p>
          {canCheck && !form.isFormOpen ? (
            <>
              <Button
                variant="outline"
                focusableWhenDisabled
                autoFocus={form.closedForm === CHECK_FORM}
                disabled={blockedReason !== null}
                aria-describedby={BLOCKED_REASON_ID}
                {...singlePress(() => form.setOpenForm(CHECK_FORM))}
              >
                {t("Check this order")}
              </Button>
              <p
                id={BLOCKED_REASON_ID}
                role="status"
                className="empty:absolute"
              >
                {blockedReason}
              </p>
            </>
          ) : null}
        </AlertDescription>
      </Alert>
      {outcome}
      {form.isFormOpen ? (
        <WorkPart>
          <CheckForm
            ticket={ticket}
            blockedReason={blockedReason}
            onCancel={() => form.setOpenForm(null)}
            onSubmit={save}
          />
        </WorkPart>
      ) : null}
    </TicketSection>
  );
}

function getNextStep({
  canCheck,
  isWebOnly,
}: {
  canCheck: boolean;
  isWebOnly: boolean;
}): string {
  if (!isWebOnly) {
    return t("Orders are checked on this shop's designated phone.");
  }

  return canCheck
    ? t("Find out what happened, then record it here.")
    : t("An owner has to check it at the shop first.");
}
