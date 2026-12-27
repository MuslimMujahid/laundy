import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Loading } from "@/components/brand/loading";
import { LoadFailure } from "@/components/shop/load-failure";
import { OutcomeUnknown } from "@/components/shop/outcome-unknown";
import { Page, Panel } from "@/components/shop/page";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { useNow } from "@/lib/hooks/use-now";
import {
  usePickupSave,
  type PickupRequest,
  type PickupSaveState,
} from "@/lib/hooks/use-pickup-save";
import { t } from "@/lib/i18n";
import { isRefused } from "@/lib/services/api/api";
import type { Pickup } from "@/lib/services/api/pickups/pickups.api";
import { pickupsQueryOptions } from "@/lib/services/api/pickups/pickups.queries";
import type { ShopSession } from "@/lib/services/api/shop/shop.api";
import { shopDaysFromNow } from "@/lib/utils/shop-time";
import { CancelForm } from "./cancel-form";
import { PickupForm } from "./pickup-form";
import { PickupItem, type PickupItemForm } from "./pickup-item";

type PickupsProps = {
  shop: Pick<ShopSession["shop"], "name" | "timeZone" | "offersPickup">;
  membershipId: string;
};

type OpenForm =
  | { name: "request" }
  /** With the request as it was then, which the change is based on. */
  | { name: PickupItemForm; pickup: Pickup };

/** Where laundry has to be fetched, and which bags wait to be weighed. */
export function Pickups({
  shop: { name: shopName, timeZone, offersPickup },
  membershipId,
}: PickupsProps) {
  const query = useQuery(pickupsQueryOptions(membershipId));
  const isOnline = useIsOnline();
  const now = useNow().wall;
  const contentRef = useRef<HTMLElement>(null);
  const focusHandlers = useFocusRecovery(contentRef);
  const [openForm, setOpenForm] = useState<OpenForm | null>(null);

  const { state, request, change, receive, cancel, checkAgain, clear } =
    usePickupSave(membershipId);

  // An answer such as 403 replaces the list shown before.
  const pickups = isRefused(query.error) ? undefined : query.data?.data;
  // While a first load is retried, the query forgets that it ever failed.
  const hasFailed = !pickups && query.errorUpdateCount > 0;
  const blockedReason = getBlockedReason(state, isOnline);

  // What was sent from a form closes it once it is saved.
  const isDone = state.step === "saved" && state.request.kind !== "receive";
  const form = isDone ? null : openForm;

  const savedId = state.step === "saved" ? state.result.id : null;
  const newsId = savedId ?? findPickupId(state);
  const isListed = pickups?.some(({ id }) => id === newsId) ?? false;
  const outcome = <Outcome state={state} onCheckAgain={checkAgain} />;

  function open(next: OpenForm | null) {
    clear();
    setOpenForm(next);
  }

  function toForm(pickup: Pickup) {
    if (!form || form.name === "request" || form.pickup.id !== pickup.id) {
      return null;
    }

    const { pickup: openedOn } = form;

    const frame = {
      blockedReason:
        blockedReason ??
        (openedOn.revision === pickup.revision
          ? null
          : t(
              "This request was changed after you opened this. Go back, then start again from the new values.",
            )),
      onCancel: () => open(null),
    };

    return form.name === "change" ? (
      <PickupForm
        pickup={openedOn}
        membershipId={membershipId}
        timeZone={timeZone}
        outcome={outcome}
        onSubmit={(values) => change(openedOn, values)}
        {...frame}
      />
    ) : (
      <>
        <CancelForm
          reference={openedOn.reference}
          state={openedOn.state}
          onSubmit={(values) => cancel(openedOn, values)}
          {...frame}
        />
        {outcome}
      </>
    );
  }

  const toItem = (pickup: Pickup) => {
    const itemForm = pickup.endedAt ? null : toForm(pickup);

    return (
      <PickupItem
        key={pickup.id}
        pickup={pickup}
        membershipId={membershipId}
        shopName={shopName}
        timeZone={timeZone}
        now={now}
        blockedReason={blockedReason}
        form={itemForm}
        outcome={newsId === pickup.id && !itemForm ? outcome : null}
        isNews={savedId === pickup.id}
        onReceive={() => {
          setOpenForm(null);
          void receive(pickup);
        }}
        onOpen={(name) => open({ name, pickup })}
      />
    );
  };

  const groups = pickups ? groupPickups(pickups, timeZone, now) : [];

  return (
    <section
      ref={contentRef}
      aria-label={t("Home pickups")}
      tabIndex={-1}
      className="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      {...focusHandlers}
    >
      <Page>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <h1 className="text-2xl font-bold lg:text-3xl">
            {t("Home pickups")}
          </h1>
          {offersPickup && form?.name !== "request" ? (
            <Button onClick={() => open({ name: "request" })}>
              {t("New request")}
            </Button>
          ) : null}
        </div>

        {offersPickup ? null : (
          <p>
            {t(
              "The shop doesn't take new requests any more. The ones below can still be finished.",
            )}
          </p>
        )}

        {form?.name === "request" ? (
          <Panel className="lg:p-8">
            <PickupForm
              pickup={null}
              membershipId={membershipId}
              timeZone={timeZone}
              blockedReason={blockedReason}
              outcome={outcome}
              onCancel={() => open(null)}
              onSubmit={request}
            />
          </Panel>
        ) : null}

        {/* Without the list, nothing else can say what became of it. */}
        {newsId !== null && !isListed ? outcome : null}

        {pickups && (!isOnline || query.isError) ? (
          <StaleNotice confirmedAt={query.dataUpdatedAt} timeZone={timeZone} />
        ) : null}

        {!pickups && !hasFailed && isOnline ? (
          <Loading>{t("Loading home pickups…")}</Loading>
        ) : null}

        {hasFailed || (!pickups && !isOnline) ? (
          <LoadFailure
            title={t("Couldn't load the home pickups")}
            error={query.error}
            isRetrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        ) : null}

        {/* Above everything that it stops, and read out when it changes. */}
        <p
          id="pickups-blocked-reason"
          role="status"
          className="text-muted-foreground empty:absolute"
        >
          {form ? null : blockedReason}
        </p>

        {pickups && groups.length === 0 ? (
          <p>{t("Nobody waits for a home pickup.")}</p>
        ) : null}

        {groups.map(({ title, items }) => (
          <section key={title} aria-label={title} className="flex flex-col">
            <h2 className="mb-3 text-xl font-bold">{title}</h2>
            <ul className="divide-y soft-card px-4 lg:px-8">
              {items.map(toItem)}
            </ul>
          </section>
        ))}
      </Page>
    </section>
  );
}

/** What needs someone first comes first. Leaves out what is empty. */
function groupPickups(
  pickups: Pickup[],
  timeZone: string,
  now: number,
): { title: string; items: Pickup[] }[] {
  const at = (pickup: Pickup) => {
    if (pickup.endedAt) {
      return "ended";
    }

    if (pickup.state === "at_shop") {
      return "here";
    }

    if (Date.parse(pickup.pickupAt) < now) {
      return "late";
    }

    return shopDaysFromNow(pickup.pickupAt, timeZone, now) === 0
      ? "today"
      : "later";
  };

  return (
    [
      ["here", t("At the shop, not weighed yet")],
      ["late", t("Should have been fetched")],
      ["today", t("Later today")],
      ["later", t("From tomorrow")],
      ["ended", t("Ended today")],
    ] as const
  )
    .map(([group, title]) => ({
      title,
      items: pickups.filter((pickup) => at(pickup) === group),
    }))
    .filter(({ items }) => items.length > 0);
}

/** Which request the last attempt was about. Null for a new one. */
function findPickupId(state: PickupSaveState): string | null {
  const request: PickupRequest | null =
    state.step === "idle" ? null : state.request;

  return request && request.kind !== "request"
    ? request.variables.pickupId
    : null;
}

function getBlockedReason(
  { step }: PickupSaveState,
  isOnline: boolean,
): string | null {
  if (step === "saving") {
    return t("Saving…");
  }

  if (step === "unknown") {
    return t("You can make other changes once the last one has been checked.");
  }

  return isOnline
    ? null
    : t("Disconnected. Nothing can be changed until the connection is back.");
}

type OutcomeProps = { state: PickupSaveState; onCheckAgain: () => void };

function Outcome({ state, onCheckAgain }: OutcomeProps) {
  switch (state.step) {
    case "unknown":
      return (
        <OutcomeUnknown
          title={t("Outcome unknown")}
          isChecking={state.isChecking}
          onCheckAgain={onCheckAgain}
        >
          {t(
            "This may or may not have been saved. Checking again sends the same request once more. It can only count once.",
          )}
        </OutcomeUnknown>
      );
    case "refused":
      return (
        <Alert variant="destructive">
          <AlertTitle>{t("Nothing was changed")}</AlertTitle>
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      );

    case "saved":
      return <Saved kind={state.request.kind} pickup={state.result} />;

    default:
      return null;
  }
}

function Saved({
  kind,
  pickup: { reference },
}: {
  kind: PickupRequest["kind"];
  pickup: Pickup;
}) {
  const [title, advice] = {
    request: () => [
      t("{reference} was saved", { reference }),
      t("Give the slip to whoever fetches it. It comes back on the bag."),
    ],
    change: () => [
      t("{reference} was changed", { reference }),
      t("Print the slip again if someone has the old one."),
    ],
    receive: () => [
      t("{reference} is at the shop", { reference }),
      t("Leave the number on the bag until the order has its own."),
    ],
    cancel: () => [
      t("{reference} was cancelled", { reference }),
      t("Tell whoever was going to fetch it."),
    ],
  }[kind]();

  return (
    <Alert role="status" variant="success">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{advice}</AlertDescription>
    </Alert>
  );
}
