import { useRef, useState, type ReactNode } from "react";
import { singlePress } from "@/components/forms/single-press";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { isOutcomeUnknown, toApiError } from "@/lib/services/api/api";
import type { StaffRole } from "@/lib/services/api/shop/shop.api";
import type { StaffMember } from "@/lib/services/api/staff/staff.api";
import { useCreatePasswordLink } from "@/lib/services/api/staff/staff.queries";
import { AccessForm } from "./access-form";
import { PasswordLinkFailure, PasswordLinkNotice } from "./password-link";
import { ROLE_LABELS } from "./staff-roles";

export type OpenPanel = "access" | "deactivate" | "second-factor";

type StaffItemProps = {
  member: StaffMember;
  /** Who the page was opened by. */
  ownMembershipId: string;
  /** Takes a session that began with a code. */
  canLetOwnersIn: boolean;
  timeZone: string;
  openPanel: OpenPanel | null;
  /** Why nothing can be sent right now, or null. */
  blockedReason: string | null;
  blockedReasonId: string;
  /** What became of the last change to this person. */
  outcome: ReactNode;
  onOpen: (panel: OpenPanel | null) => void;
  onChange: (access: Pick<StaffMember, "roles" | "active">) => Promise<void>;
  onResetSecondFactor: () => Promise<void>;
};

export function StaffItem({
  member,
  ownMembershipId,
  canLetOwnersIn,
  timeZone,
  openPanel,
  blockedReason,
  blockedReasonId,
  outcome,
  onOpen,
  onChange,
  onResetSecondFactor,
}: StaffItemProps) {
  const {
    membershipId,
    name,
    email,
    roles,
    active,
    signIn,
    secondFactor,
    revision,
  } = member;

  const itemRef = useRef<HTMLLIElement>(null);
  const focusHandlers = useFocusRecovery(itemRef);
  const passwordLink = useCreatePasswordLink();
  /** The person's revision when the link was made. */
  const [linkRevision, setLinkRevision] = useState<number | null>(null);
  const mayMakeLink = canLetOwnersIn || !roles.includes("owner");
  const isSelf = membershipId === ownMembershipId;

  function open(panel: OpenPanel | null) {
    passwordLink.reset();
    onOpen(panel);
  }

  function change(access: Pick<StaffMember, "roles" | "active">) {
    passwordLink.reset();

    return onChange(access);
  }

  const blocked = {
    focusableWhenDisabled: true,
    disabled: blockedReason !== null,
    "aria-describedby": blockedReasonId,
  };

  const linkLabel =
    signIn === "ready" ? "New password link" : "Make password link";

  return (
    <li
      ref={itemRef}
      aria-label={name}
      tabIndex={-1}
      className="flex flex-col gap-4 rounded-lg py-5 outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
      {...focusHandlers}
    >
      <div className="flex flex-col gap-1">
        <p className="font-medium">{name}</p>
        <p className="text-sm break-all text-muted-foreground">{email}</p>
        <p className="text-sm">
          {active ? toRoleText(roles) : "Deactivated"}
          {active && signIn === "no_password" ? " · No password yet" : null}
          {active && secondFactor ? " · Two-step sign-in" : null}
        </p>
        {isSelf ? (
          <p className="text-sm text-muted-foreground">
            This is you. Only another owner can change your access.
          </p>
        ) : null}
      </div>

      {isSelf || openPanel ? null : (
        <div className="flex flex-wrap gap-2">
          {active ? (
            <>
              <Button
                variant="outline"
                size="sm"
                aria-label={`Change access of ${name}`}
                onClick={() => open("access")}
              >
                Change access
              </Button>
              {mayMakeLink ? (
                <Button
                  variant="outline"
                  size="sm"
                  {...blocked}
                  disabled={blocked.disabled || passwordLink.isPending}
                  aria-label={`${linkLabel} for ${name}`}
                  onClick={() => {
                    setLinkRevision(revision);

                    passwordLink.mutate({
                      staffId: membershipId,
                      membershipId: ownMembershipId,
                    });
                  }}
                >
                  {passwordLink.isPending ? "Making…" : linkLabel}
                </Button>
              ) : null}
              {secondFactor && canLetOwnersIn ? (
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Reset two-step sign-in of ${name}`}
                  onClick={() => open("second-factor")}
                >
                  Reset two-step sign-in
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                aria-label={`Deactivate ${name}`}
                onClick={() => open("deactivate")}
              >
                Deactivate
              </Button>
            </>
          ) : (
            <Button
              // Otherwise it turns into "Change access" and keeps the focus.
              key="reactivate"
              variant="outline"
              size="sm"
              {...blocked}
              aria-label={`Reactivate ${name}`}
              onClick={() => void change({ roles, active: true })}
            >
              Reactivate
            </Button>
          )}
        </div>
      )}

      {openPanel === "access" ? (
        <AccessForm
          name={name}
          roles={roles}
          blockedReason={blockedReason}
          blockedReasonId={blockedReasonId}
          onCancel={() => open(null)}
          onSubmit={(chosen: StaffRole[]) => change({ roles: chosen, active })}
        />
      ) : null}

      {openPanel === "deactivate" ? (
        <Alert>
          <AlertTitle>Deactivate {name}?</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <p>
              They are signed out everywhere at once and can&apos;t open the
              shop any more. What they recorded stays, with their name.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                autoFocus
                variant="outline"
                size="sm"
                onClick={() => open(null)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                {...blocked}
                {...singlePress(() => void change({ roles, active: false }))}
              >
                Yes, deactivate
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : null}

      {openPanel === "second-factor" ? (
        <Alert>
          <AlertTitle>Reset the two-step sign-in of {name}?</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <p>
              Do this when they lost their phone and their recovery codes. First
              make sure that you are really talking to them. They are signed out
              everywhere, and their password alone is then enough at the shop.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                autoFocus
                variant="outline"
                size="sm"
                onClick={() => open(null)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                {...blocked}
                {...singlePress(() => void onResetSecondFactor())}
              >
                Yes, reset
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Someone else may have ended it by deactivating the person. */}
      {passwordLink.data && linkRevision === revision ? (
        <PasswordLinkNotice
          // A new link starts from the beginning.
          key={passwordLink.data.data.token}
          id={membershipId}
          name={name}
          link={passwordLink.data.data}
          timeZone={timeZone}
          onDone={passwordLink.reset}
        />
      ) : null}

      {passwordLink.isError ? (
        <PasswordLinkFailure
          message={
            isOutcomeUnknown(passwordLink.error)
              ? null
              : toApiError(passwordLink.error, "Please try again").message
          }
        />
      ) : null}

      {outcome}
    </li>
  );
}

const toRoleText = (roles: StaffRole[]) =>
  roles.map((role) => ROLE_LABELS[role]).join(", ");
