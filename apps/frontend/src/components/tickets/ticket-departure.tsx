import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { z } from "zod";
import { Choice } from "@/components/forms/choice";
import { FormFrame } from "@/components/forms/form-frame";
import { TextField } from "@/components/forms/text-field";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { useAppForm } from "@/lib/hooks/forms";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import {
  useOneTimeAction,
  type OneTimeActionOutcome,
} from "@/lib/hooks/use-one-time-action";
import { t, textKey } from "@/lib/i18n";
import { couriersQueryOptions } from "@/lib/services/api/delivery/delivery.queries";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { useDepart } from "@/lib/services/api/tickets/tickets.queries";
import { toHoldState } from "./hold-state";
import type { CounterWork } from "./ticket-payment";
import { TicketSection } from "./ticket-section";
import { findOpenTrip } from "./trips";
import { WorkPart } from "./work-card";

/** Someone of the shop, or the name of anyone else. */
type CourierChoice = { courierId: string } | { courierName: string };

export type DepartureWork = ReturnType<typeof useDeparture>;

/** Kept by the page, because a departure also decides what comes next. */
export function useDeparture(
  { ticket, shopId, membershipId, isActive }: CounterWork,
  /** Whether this page sent something else that may or may not be saved. */
  isOtherwiseUncertain: boolean,
) {
  const { id: ticketId, lines, payment, holds, revision, trips } = ticket;
  const { mutateAsync: depart } = useDepart();
  const courier = useRef<CourierChoice | null>(null);
  const openTrip = findOpenTrip(ticket);

  // Staff compare again after any hold, and look at a new address first.
  const askedState = `${revision} ${toHoldState(ticket)}`;
  const [askingFor, setAskingFor] = useState<string | null>(null);
  const [wasCancelled, setWasCancelled] = useState(false);

  const { state, run, checkAgain } = useOneTimeAction({
    action: "departure",
    shopId,
    ticket,
    isActive,
    recordedId: openTrip?.actionId ?? null,
    endedIds: trips
      .filter(({ outcome }) => outcome !== null)
      .map(({ actionId }) => actionId),
    send: (actionId) =>
      depart({
        ticketId,
        actionId,
        membershipId,
        expectedRevision: revision,
        ...(courier.current ?? { courierName: "" }),
      }),
  });

  const outcome = state.step === "ready" ? state.outcome : null;

  const isOver =
    ticket.collection !== null ||
    ticket.cancellation !== null ||
    ticket.recovery !== null;

  // Also true if the ticket couldn't be loaded again to show the departure.
  const isOut = openTrip !== null || outcome?.kind === "someone-else";

  const isStopped =
    holds.some(({ resolution }) => !resolution) || isOtherwiseUncertain;

  /** Whether everything that comes before a departure is done. */
  const isAllowed =
    isActive &&
    !isOver &&
    !isOut &&
    !isStopped &&
    ticket.delivery !== null &&
    payment !== null &&
    lines.every(({ progress }) => progress === "ready");

  // Loaded before the question opens, so the names don't push its answers down.
  useQuery({ ...couriersQueryOptions(membershipId), enabled: isAllowed });

  return {
    outcome: isOver ? null : outcome,
    state,
    checkAgain,
    isUnknown: !isOver && !isOut && state.step === "unknown",
    isStopped,
    isAllowed,
    isAsking: isAllowed && askingFor === askedState && state.step !== "unknown",
    /** Whether staff left the question. Its button gets the focus back. */
    wasCancelled,
    ask: () => {
      setWasCancelled(false);
      setAskingFor(askedState);
    },
    cancel: () => {
      setWasCancelled(true);
      setAskingFor(null);
    },
    /** Closes the question for something else, unless it was confirmed. */
    close: () => {
      if (state.step !== "sending") {
        setWasCancelled(false);
        setAskingFor(null);
      }
    },
    confirm: async (choice: CourierChoice) => {
      courier.current = choice;
      await run();
      setAskingFor(null);
    },
  };
}

type TicketDepartureProps = {
  ticket: Ticket;
  membershipId: string;
  departure: DepartureWork;
  /** Whether staff are saying how the trip went, so the bag has left. */
  isResultAsked: boolean;
};

/** Who takes the laundry to the customer, and what became of that record. */
export function TicketDeparture({
  ticket,
  membershipId,
  departure,
  isResultAsked,
}: TicketDepartureProps) {
  const { state, isUnknown, isAsking } = departure;

  const isSaved =
    departure.outcome?.kind === "accepted" ||
    departure.outcome?.kind === "found";

  const outcome = isResultAsked && isSaved ? null : departure.outcome;

  if (!outcome && !isUnknown && !isAsking) {
    return null;
  }

  return (
    <TicketSection title={t("Departure")} isTitleHidden>
      {isUnknown ? (
        <OutcomeUnknown
          title={t("Outcome unknown. Don't give the bag to anyone yet")}
          isChecking={state.step === "unknown" && state.isChecking}
          onCheckAgain={departure.checkAgain}
        >
          {t("This departure may or may not have been recorded.")}
        </OutcomeUnknown>
      ) : null}
      {outcome ? (
        <DepartureNotice
          outcome={outcome}
          courierName={findOpenTrip(ticket)?.courierName ?? ""}
          canTryAgain={!departure.isStopped}
        />
      ) : null}
      {isAsking ? (
        <WorkPart>
          <DepartureForm
            ticket={ticket}
            membershipId={membershipId}
            departure={departure}
          />
        </WorkPart>
      ) : null}
    </TicketSection>
  );
}

type DepartureNoticeProps = {
  outcome: OneTimeActionOutcome;
  courierName: string;
  canTryAgain: boolean;
};

/** What to do with the bag, depending on whose request was recorded. */
function DepartureNotice({
  outcome,
  courierName,
  canTryAgain,
}: DepartureNoticeProps) {
  switch (outcome.kind) {
    case "accepted":
      return (
        <Alert variant="success" role="alert" className="rounded-none">
          <AlertTitle>
            {t("Give the bag to {name} now", { name: courierName })}
          </AlertTitle>
          <AlertDescription>
            {t("The slip with the address goes along.")}
          </AlertDescription>
        </Alert>
      );
    case "found":
      return (
        <Alert className="rounded-none border-t">
          <AlertTitle>{t("This departure had been recorded")}</AlertTitle>
          <AlertDescription>
            {t(
              "If the bag is still here, give it to {name} now. If it already left, there is nothing left to do.",
              { name: courierName },
            )}
          </AlertDescription>
        </Alert>
      );
    case "someone-else":
      return (
        <Alert variant="destructive" className="rounded-none">
          <AlertTitle>{t("Don't give the bag to anyone")}</AlertTitle>
          <AlertDescription>
            {t(
              "A colleague had already sent this order out. Your departure was not recorded.",
            )}
          </AlertDescription>
        </Alert>
      );
    default:
      return (
        <Alert variant="destructive" className="rounded-none">
          <AlertTitle>
            {t("The departure was not recorded. Don't give the bag away yet")}
          </AlertTitle>
          <AlertDescription>
            {outcome.kind === "refused"
              ? outcome.message
              : canTryAgain
                ? t(
                    "Record it again. If the first attempt still arrives, it won't count twice.",
                  )
                : null}
          </AlertDescription>
        </Alert>
      );
  }
}

const OTHER = "other";

const departureSchema = z
  .object({
    courier: z.string(),
    name: z.string().trim(),
    hasCompared: z.boolean(),
  })
  .superRefine(({ courier, name, hasCompared }, context) => {
    const refuse = (field: string, message: string) =>
      context.addIssue({ code: "custom", path: [field], message });

    if (!courier) {
      refuse("courier", textKey("Choose who takes it"));
    }

    if (courier === OTHER && !name) {
      refuse("name", textKey("Enter who takes it"));
    } else if (courier === OTHER && name.length > 60) {
      refuse("name", textKey("Use at most 60 characters"));
    }

    if (!hasCompared) {
      refuse(
        "hasCompared",
        textKey("Compare the number first, then tick the box"),
      );
    }
  });

function DepartureForm({
  ticket: { reference },
  membershipId,
  departure: { state, cancel, confirm },
}: Omit<TicketDepartureProps, "isResultAsked">) {
  const isOnline = useIsOnline();
  const couriers = useQuery(couriersQueryOptions(membershipId));

  const form = useAppForm({
    defaultValues: { courier: "", name: "", hasCompared: false },
    validators: { onSubmit: departureSchema },
    onSubmit: ({ value: { courier, name } }) =>
      confirm(
        courier === OTHER
          ? { courierName: name.trim() }
          : { courierId: courier },
      ),
  });

  const blockedReason =
    state.step === "sending"
      ? t("Saving…")
      : isOnline
        ? null
        : t(
            "Disconnected. Nothing can leave until the connection is back. Don't give the bag away yet.",
          );

  return (
    <FormFrame
      title={t("Who takes it to the customer?")}
      submitLabel={t("Record the departure")}
      blockedReason={blockedReason}
      onSubmit={() => void form.handleSubmit()}
      onCancel={cancel}
    >
      <FieldGroup>
        <form.Field name="courier">
          {(field) => (
            <Choice
              name="courier"
              legend={t("Courier")}
              hint={
                couriers.isError
                  ? t("The names of the staff couldn't be loaded.")
                  : undefined
              }
              startsFocused
              value={field.state.value || null}
              options={[
                ...(couriers.data?.data ?? []).map((courier) => ({
                  value: courier.membershipId,
                  label: courier.name,
                })),
                { value: OTHER, label: t("Someone else") },
              ]}
              errors={field.state.meta.errors}
              onChange={field.handleChange}
            />
          )}
        </form.Field>
        <form.Subscribe selector={({ values }) => values.courier === OTHER}>
          {(isOther) =>
            isOther ? (
              <form.Field name="name">
                {(field) => (
                  <TextField
                    id="courier-name"
                    label={t("Name of the courier")}
                    hint={t("Or of the courier service.")}
                    autoFocus
                    value={field.state.value}
                    errors={field.state.meta.errors}
                    onBlur={field.handleBlur}
                    onChange={field.handleChange}
                  />
                )}
              </form.Field>
            ) : null
          }
        </form.Subscribe>
        <form.Field name="hasCompared">
          {(field) => (
            <Field orientation="horizontal">
              <Checkbox
                id="departure-compared"
                checked={field.state.value}
                aria-invalid={field.state.meta.errors.length > 0}
                aria-describedby="departure-compared-error"
                onBlur={field.handleBlur}
                onCheckedChange={field.handleChange}
              />
              <FieldContent>
                <FieldLabel htmlFor="departure-compared">
                  {t("{reference} is on the label of every bag", { reference })}
                </FieldLabel>
                <FieldError
                  id="departure-compared-error"
                  errors={field.state.meta.errors}
                />
              </FieldContent>
            </Field>
          )}
        </form.Field>
      </FieldGroup>
    </FormFrame>
  );
}
