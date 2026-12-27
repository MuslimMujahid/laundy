import { Link } from "@tanstack/react-router";
import { TriangleAlertIcon } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { singlePress } from "@/components/forms/single-press";
import { Button, buttonVariants } from "@/components/ui/button";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { rich, t } from "@/lib/i18n";
import type {
  Pickup,
  PickupChange,
} from "@/lib/services/api/pickups/pickups.api";
import { cn } from "@/lib/utils/cn";
import { describeDayAndTime, describePast } from "@/lib/utils/shop-time";
import { useSlipPrint } from "./print-slip";

const REASON_ID = "pickups-blocked-reason";

const CHANGE_LABELS: Record<PickupChange["kind"], () => string> = {
  requested: () => t("Saved"),
  changed: () => t("Changed"),
  arrived: () => t("Brought to the shop"),
  cancelled: () => t("Cancelled"),
};

export type PickupItemForm = "change" | "cancel";

type PickupItemProps = {
  pickup: Pickup;
  membershipId: string;
  shopName: string;
  timeZone: string;
  now: number;
  /** Why nothing can be changed right now, or null. */
  blockedReason: string | null;
  /** The form that is open for it. It takes the place of the buttons. */
  form: ReactNode;
  /** What became of the last attempt, unless a form shows it. */
  outcome: ReactNode;
  /** Whether that has just changed it, which can have moved it on the page. */
  isNews: boolean;
  onReceive: () => void;
  onOpen: (form: PickupItemForm) => void;
};

/** One request, with what staff can do about it. */
export function PickupItem({
  pickup,
  membershipId,
  shopName,
  timeZone,
  now,
  blockedReason,
  form,
  outcome,
  isNews,
  onReceive,
  onOpen,
}: PickupItemProps) {
  const { id: pickupId, reference, state, endedAt } = pickup;
  const itemRef = useRef<HTMLLIElement>(null);
  const focusHandlers = useFocusRecovery(itemRef);

  const slip = useSlipPrint({ pickupId, membershipId, shopName, timeZone });

  // The button that was pressed is gone, or in another part of the page.
  useEffect(() => {
    if (isNews) {
      itemRef.current?.focus();
    }
  }, [isNews]);

  /** Every item has the same buttons, so their names say which one it is. */
  const nameOf = (label: string) => `${label}, ${reference}`;

  const orderLink = (label: string, className: string) => (
    <Link
      to="/pickups/$pickupId"
      params={{ pickupId }}
      aria-label={nameOf(label)}
      className={className}
    >
      {label}
    </Link>
  );

  const small = { variant: "link", size: "inline" } as const;

  return (
    <li
      ref={itemRef}
      aria-label={reference}
      tabIndex={-1}
      className="@container -mx-3 flex scroll-mt-24 flex-col gap-4 px-3 py-5 focus-visible:rounded-lg focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring"
      {...focusHandlers}
    >
      <div className="flex flex-col gap-4 @2xl:flex-row @2xl:items-start @2xl:justify-between @2xl:gap-8">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-lg font-semibold break-words">
            <span className="font-bold whitespace-nowrap">{reference}</span>{" "}
            <span className="ml-1">{pickup.customerName}</span>
          </p>
          <AgreedTime pickup={pickup} timeZone={timeZone} now={now} />
          {endedAt ? (
            <Ending pickup={pickup} />
          ) : (
            <>
              <p className="break-words">{pickup.address}</p>
              {pickup.note ? (
                <p className="break-words text-muted-foreground">
                  {pickup.note}
                </p>
              ) : null}
              <p className="break-words">{pickup.customerPhone}</p>
            </>
          )}
          <LastChange pickup={pickup} timeZone={timeZone} now={now} />
        </div>

        {endedAt || form ? null : (
          <div className="flex shrink-0 flex-col gap-2 @2xl:items-end">
            {state === "at_shop" ? (
              orderLink(t("Weigh and make the order"), buttonVariants())
            ) : (
              <Button
                focusableWhenDisabled
                variant="outline"
                disabled={blockedReason !== null}
                aria-label={nameOf(t("The bag is here"))}
                aria-describedby={REASON_ID}
                {...singlePress(onReceive)}
              >
                {t("The bag is here")}
              </Button>
            )}
            <div className="flex flex-wrap gap-x-5 gap-y-1 @2xl:justify-end">
              {state === "requested"
                ? orderLink(
                    t("Weigh it now"),
                    cn(buttonVariants(small), "min-h-11"),
                  )
                : null}
              <Button
                {...small}
                className="min-h-11"
                focusableWhenDisabled
                disabled={slip.isPreparing}
                aria-label={nameOf(t("Print the slip"))}
                {...singlePress(() => void slip.print())}
              >
                {t("Print the slip")}
              </Button>
              <Button
                {...small}
                className="min-h-11"
                focusableWhenDisabled
                disabled={blockedReason !== null}
                aria-label={nameOf(t("Change"))}
                aria-describedby={REASON_ID}
                {...singlePress(() => onOpen("change"))}
              >
                {t("Change")}
              </Button>
              <Button
                {...small}
                className="min-h-11"
                focusableWhenDisabled
                disabled={blockedReason !== null}
                aria-label={nameOf(t("Cancel"))}
                aria-describedby={REASON_ID}
                {...singlePress(() => onOpen("cancel"))}
              >
                {t("Cancel")}
              </Button>
            </div>
            <p role="status" className="text-sm empty:absolute @2xl:max-w-80">
              {slip.failure}
            </p>
          </div>
        )}
      </div>
      {form}
      {outcome}
      {slip.sheet}
    </li>
  );
}

type PickupNow = { pickup: Pickup; timeZone: string; now: number };

function AgreedTime({ pickup: { state, pickupAt }, timeZone, now }: PickupNow) {
  const time = describeDayAndTime(pickupAt, timeZone, now);

  return state === "requested" && Date.parse(pickupAt) < now ? (
    <p className="flex items-center gap-2 font-semibold text-destructive">
      <TriangleAlertIcon
        aria-hidden="true"
        className="size-5 shrink-0 stroke-[2.25]"
      />
      {t("Agreed for {time}, now late", { time })}
    </p>
  ) : (
    <p className="font-semibold">{t("Agreed for {time}", { time })}</p>
  );
}

function Ending({
  pickup: { ticketReference, changes },
}: Pick<PickupNow, "pickup">) {
  return (
    <p className="break-words">
      {ticketReference
        ? rich("Became order {link}", {
            link: (
              <Link
                to="/tickets/$reference"
                params={{ reference: ticketReference }}
                className="font-semibold underline underline-offset-4"
              >
                {ticketReference}
              </Link>
            ),
          })
        : t("Cancelled: {reason}", { reason: changes[0]?.reason ?? "" })}
    </p>
  );
}

function LastChange({ pickup: { changes }, timeZone, now }: PickupNow) {
  const [last] = changes;

  return last ? (
    <p className="text-sm text-muted-foreground">
      {t("{change} by {name} {time}", {
        change: CHANGE_LABELS[last.kind](),
        name: last.staffName,
        time: describePast(last.changedAt, timeZone, now),
      })}
    </p>
  ) : null;
}
