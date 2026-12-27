import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronLeftIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Loading } from "@/components/brand/loading";
import { LoadFailure } from "@/components/shop/load-failure";
import { Page, Panel } from "@/components/shop/page";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Button } from "@/components/ui/button";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { useStaffSave, type StaffSaveState } from "@/lib/hooks/use-staff-save";
import { rich, t } from "@/lib/i18n";
import { isRefused } from "@/lib/services/api/api";
import { staffQueryOptions } from "@/lib/services/api/staff/staff.queries";
import { cn } from "@/lib/utils/cn";
import { AddStaffForm } from "./add-staff-form";
import { StaffList } from "./staff-list";
import { StaffOutcome } from "./staff-outcome";
import { StaffPerson, type OpenPanel } from "./staff-person";

type StaffProps = {
  membershipId: string;
  /** Whether the owner signed in with a code. */
  hasSecondFactor: boolean;
  timeZone: string;
};

/** One at a time, so it is always clear what a result is about. */
type Opened =
  | { kind: "add" }
  | {
      kind: "person";
      staffId: string;
      /** Started from this revision of the person. */
      panel: { name: OpenPanel; revision: number } | null;
    };

/** Where the owner decides who gets access, and to what. */
export function Staff({ membershipId, hasSecondFactor, timeZone }: StaffProps) {
  const staffQuery = useQuery(staffQueryOptions());
  const isOnline = useIsOnline();
  const contentRef = useRef<HTMLElement>(null);
  const focusHandlers = useFocusRecovery(contentRef);
  const [opened, setOpened] = useState<Opened | null>(null);
  /** Who or what was open before, which gets the keyboard focus back. */
  const [lastOpened, setLastOpened] = useState<Opened | null>(null);

  const { state, add, changeAccess, resetSecondFactor, checkAgain, clear } =
    useStaffSave(membershipId, (added) =>
      setOpened({ kind: "person", staffId: added.membershipId, panel: null }),
    );

  // An answer such as 403 replaces the list shown before.
  const staff = isRefused(staffQuery.error) ? undefined : staffQuery.data?.data;
  // While a first load is retried, the query forgets that it ever failed.
  const hasFailed = !staff && staffQuery.errorUpdateCount > 0;
  const blockedReason = getBlockedReason(state, isOnline);
  const isAdding = opened?.kind === "add";
  const openId = opened?.kind === "person" ? opened.staffId : null;
  const member = staff?.find((one) => one.membershipId === openId);

  function open(next: Opened | null) {
    clear();
    setLastOpened(opened);
    setOpened(next);
  }

  /** Closed once another owner changed what the form started from. */
  const openPanel =
    opened?.kind === "person" && opened.panel?.revision === member?.revision
      ? (opened.panel?.name ?? null)
      : null;

  if (!staff) {
    return (
      <Page>
        <h1 className="text-2xl font-bold lg:text-3xl">{t("Staff")}</h1>
        {hasFailed || !isOnline ? (
          <LoadFailure
            title={t("Couldn't load the staff")}
            error={staffQuery.error}
            isRetrying={staffQuery.isFetching}
            onRetry={() => void staffQuery.refetch()}
          />
        ) : (
          <Loading>{t("Loading staff…")}</Loading>
        )}
      </Page>
    );
  }

  const isListOnly = !isAdding && !member;

  return (
    <section
      ref={contentRef}
      aria-label={t("Staff")}
      tabIndex={-1}
      className="flex flex-1 flex-col focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring lg:flex-row"
      {...focusHandlers}
    >
      <div
        className={cn(
          "flex-col lg:flex lg:w-[35%] lg:max-w-125 lg:min-w-88 lg:shrink-0 lg:bg-card",
          // There is no room for both on a phone.
          isListOnly ? "flex" : "hidden",
        )}
      >
        <div className="flex items-center justify-between gap-4 p-4 pt-9 lg:border-b lg:px-6 lg:pb-5">
          <h1 className="text-2xl font-bold">{t("Staff")}</h1>
          <Button
            // The form is gone, and the keyboard focus with it.
            key={lastOpened?.kind === "add" && isListOnly ? "return" : "start"}
            autoFocus={lastOpened?.kind === "add" && isListOnly}
            onClick={() => open({ kind: "add" })}
          >
            {t("Add someone")}
          </Button>
        </div>
        <StaffList
          staff={staff}
          ownMembershipId={membershipId}
          openId={openId}
          returnToId={
            isListOnly && lastOpened?.kind === "person"
              ? lastOpened.staffId
              : null
          }
          onOpen={(staffId) => open({ kind: "person", staffId, panel: null })}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-4 px-4 pt-6 pb-8 lg:gap-5 lg:px-8 lg:pt-11">
        {isListOnly ? null : (
          <Button
            variant="link"
            size="inline"
            className="min-h-11 self-start lg:hidden"
            onClick={() => open(null)}
          >
            <ChevronLeftIcon aria-hidden="true" />
            {t("All staff")}
          </Button>
        )}

        {!isOnline || staffQuery.isError ? (
          <StaleNotice
            confirmedAt={staffQuery.dataUpdatedAt}
            timeZone={timeZone}
          />
        ) : null}

        <StaffOutcome state={state} onCheckAgain={checkAgain} />

        {isAdding ? (
          <Panel>
            <AddStaffForm
              blockedReason={blockedReason}
              onCancel={() => open(null)}
              onSubmit={add}
            />
          </Panel>
        ) : null}

        {member ? (
          <StaffPerson
            key={member.membershipId}
            member={member}
            ownMembershipId={membershipId}
            canLetOwnersIn={hasSecondFactor}
            timeZone={timeZone}
            openPanel={openPanel}
            blockedReason={blockedReason}
            onOpen={(name) =>
              open({
                kind: "person",
                staffId: member.membershipId,
                panel: name && { name, revision: member.revision },
              })
            }
            onChange={(access) =>
              changeAccess({
                staffId: member.membershipId,
                expectedRevision: member.revision,
                ...access,
              })
            }
            onResetSecondFactor={async () => {
              await resetSecondFactor(member.membershipId);

              setOpened({
                kind: "person",
                staffId: member.membershipId,
                panel: null,
              });
            }}
          />
        ) : null}

        {isListOnly ? (
          <div className="hidden max-w-120 flex-col gap-2 p-8 lg:m-auto lg:flex">
            <h2 className="text-2xl font-bold">{t("Choose someone")}</h2>
            <p className="text-lg text-muted-foreground">
              {t(
                "Then you can change what they do, or give them a password link.",
              )}
            </p>
          </div>
        ) : null}

        {hasSecondFactor ? null : (
          <p className="text-muted-foreground">
            {rich(
              "To give someone the owner role, or an owner a password link, you need {link}.",
              {
                link: (
                  <Link
                    to="/two-step"
                    className="font-semibold underline underline-offset-4"
                  >
                    {t("two-step sign-in")}
                  </Link>
                ),
              },
            )}
          </p>
        )}
      </div>
    </section>
  );
}

function getBlockedReason(
  { step }: StaffSaveState,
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
