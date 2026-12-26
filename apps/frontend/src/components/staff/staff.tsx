import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { LoadFailure } from "@/components/shop/load-failure";
import { StaleNotice } from "@/components/shop/stale-notice";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { useIsOnline } from "@/lib/hooks/use-is-online";
import { useStaffSave, type StaffSaveState } from "@/lib/hooks/use-staff-save";
import { isRefused } from "@/lib/services/api/api";
import type { StaffMember } from "@/lib/services/api/staff/staff.api";
import { staffQueryOptions } from "@/lib/services/api/staff/staff.queries";
import { AddStaffForm } from "./add-staff-form";
import { StaffItem, type OpenPanel } from "./staff-item";
import { StaffOutcome } from "./staff-outcome";

const BLOCKED_REASON_ID = "staff-blocked-reason";

type StaffProps = {
  membershipId: string;
  /** Whether the owner signed in with a code. */
  hasSecondFactor: boolean;
  timeZone: string;
};

/** One at a time, so it is always clear what a result is about. */
type Opened =
  { panel: "add" } | { panel: OpenPanel; staffId: string; revision: number };

/** Where the owner decides who gets access, and to what. */
export function Staff({ membershipId, hasSecondFactor, timeZone }: StaffProps) {
  const staffQuery = useQuery(staffQueryOptions());
  const isOnline = useIsOnline();
  const contentRef = useRef<HTMLElement>(null);
  const focusHandlers = useFocusRecovery(contentRef);
  const [opened, setOpened] = useState<Opened | null>(null);

  const { state, add, changeAccess, resetSecondFactor, checkAgain, clear } =
    useStaffSave(membershipId, () => setOpened(null));

  // An answer such as 403 replaces the list shown before.
  const staff = isRefused(staffQuery.error) ? undefined : staffQuery.data?.data;
  // While a first load is retried, the query forgets that it ever failed.
  const hasFailed = !staff && staffQuery.errorUpdateCount > 0;
  const blockedReason = getBlockedReason(state, isOnline);
  const isAdding = opened?.panel === "add";

  const changedId =
    state.step !== "idle" && "staffId" in state.request
      ? state.request.staffId
      : null;

  const outcome = <StaffOutcome state={state} onCheckAgain={checkAgain} />;

  function open(next: Opened | null) {
    clear();
    setOpened(next);
  }

  /** Closed once another owner changed what the form started from. */
  function getOpenPanel({ membershipId: id, revision }: StaffMember) {
    return opened !== null &&
      opened.panel !== "add" &&
      opened.staffId === id &&
      opened.revision === revision
      ? opened.panel
      : null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1 className="text-2xl">Staff</h1>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <section
          ref={contentRef}
          aria-label="Staff"
          tabIndex={-1}
          className="flex flex-col gap-6 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:ring-offset-8"
          {...focusHandlers}
        >
          {!staff && !hasFailed && isOnline ? (
            <p aria-busy="true">Loading staff…</p>
          ) : null}

          {staff && (!isOnline || staffQuery.isError) ? (
            <StaleNotice
              confirmedAt={staffQuery.dataUpdatedAt}
              timeZone={timeZone}
            />
          ) : null}

          {hasFailed || (!staff && !isOnline) ? (
            <LoadFailure
              title="Couldn't load the staff"
              error={staffQuery.error}
              isRetrying={staffQuery.isFetching}
              onRetry={() => void staffQuery.refetch()}
            />
          ) : null}

          {staff ? (
            <>
              <p
                id={BLOCKED_REASON_ID}
                role="status"
                className="text-sm text-muted-foreground empty:hidden"
              >
                {blockedReason}
              </p>

              {hasSecondFactor ? null : (
                <p className="text-sm text-muted-foreground">
                  To give someone the owner role, or an owner a password link,
                  you need <Link to="/two-step">two-step sign-in</Link>.
                </p>
              )}

              {isAdding ? (
                <AddStaffForm
                  blockedReason={blockedReason}
                  blockedReasonId={BLOCKED_REASON_ID}
                  onCancel={() => open(null)}
                  onSubmit={add}
                />
              ) : (
                <Button
                  className="self-start"
                  onClick={() => open({ panel: "add" })}
                >
                  Add someone
                </Button>
              )}

              {changedId === null ? outcome : null}

              <ul className="flex flex-col divide-y">
                {staff.map((member) => (
                  <StaffItem
                    key={member.membershipId}
                    member={member}
                    ownMembershipId={membershipId}
                    canLetOwnersIn={hasSecondFactor}
                    timeZone={timeZone}
                    openPanel={getOpenPanel(member)}
                    blockedReason={blockedReason}
                    blockedReasonId={BLOCKED_REASON_ID}
                    outcome={changedId === member.membershipId ? outcome : null}
                    onOpen={(panel) =>
                      open(
                        panel && {
                          panel,
                          staffId: member.membershipId,
                          revision: member.revision,
                        },
                      )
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
                      setOpened(null);
                    }}
                  />
                ))}
              </ul>
            </>
          ) : null}
        </section>
      </CardContent>
    </Card>
  );
}

function getBlockedReason(
  { step }: StaffSaveState,
  isOnline: boolean,
): string | null {
  if (step === "saving") {
    return "Saving…";
  }

  if (step === "unknown") {
    return "You can make other changes once the last one has been checked.";
  }

  return isOnline
    ? null
    : "Disconnected. Nothing can be changed until the connection is back.";
}
