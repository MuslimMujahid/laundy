import { useLayoutEffect, useRef, useState } from "react";
import { ConfirmPanel } from "@/components/forms/confirm-panel";
import { Panel } from "@/components/shop/page";
import { Button } from "@/components/ui/button";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { isOutcomeUnknown, toApiError } from "@/lib/services/api/api";
import type { StaffRole } from "@/lib/services/api/shop/shop.api";
import type { StaffMember } from "@/lib/services/api/staff/staff.api";
import { useCreatePasswordLink } from "@/lib/services/api/staff/staff.queries";
import { AccessForm } from "./access-form";
import { PasswordLinkFailure, PasswordLinkNotice } from "./password-link";
import { ROLE_LABELS } from "./staff-roles";

const BLOCKED_REASON_ID = "staff-blocked-reason";

export type OpenPanel = "access" | "deactivate" | "second-factor";

type StaffPersonProps = {
  member: StaffMember;
  /** Who the page was opened by. */
  ownMembershipId: string;
  /** Takes a session that began with a code. */
  canLetOwnersIn: boolean;
  timeZone: string;
  openPanel: OpenPanel | null;
  /** Why nothing can be sent right now, or null. */
  blockedReason: string | null;
  onOpen: (panel: OpenPanel | null) => void;
  onChange: (access: Pick<StaffMember, "roles" | "active">) => Promise<void>;
  onResetSecondFactor: () => Promise<void>;
};

/** One person, and what the owner can do about their access. */
export function StaffPerson({
  member,
  ownMembershipId,
  canLetOwnersIn,
  timeZone,
  openPanel,
  blockedReason,
  onOpen,
  onChange,
  onResetSecondFactor,
}: StaffPersonProps) {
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

  const sectionRef = useRef<HTMLElement>(null);
  const focusHandlers = useFocusRecovery(sectionRef);
  const passwordLink = useCreatePasswordLink();
  /** The person's revision when the link was made. */
  const [linkRevision, setLinkRevision] = useState<number | null>(null);
  const mayMakeLink = canLetOwnersIn || !roles.includes("owner");
  const isSelf = membershipId === ownMembershipId;
  const hasPassword = signIn === "ready";
  const frame = { blockedReason, onCancel: () => open(null) };

  // On a phone this takes the place of the list that was just used.
  useLayoutEffect(() => sectionRef.current?.focus(), []);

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
    "aria-describedby": BLOCKED_REASON_ID,
  };

  const linkLabel = hasPassword ? "New password link" : "Make password link";

  const linkButton = mayMakeLink ? (
    <Button
      variant={hasPassword ? "outline" : "default"}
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
  ) : null;

  return (
    <section
      ref={sectionRef}
      aria-label={name}
      tabIndex={-1}
      className="flex flex-col gap-5 rounded-lg outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      {...focusHandlers}
    >
      <Panel>
        <div>
          <h2 className="text-2xl font-bold break-words lg:text-3xl">{name}</h2>
          <p className="break-all text-muted-foreground lg:mt-1">{email}</p>
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-lg font-semibold">
            {active ? toRoleText(roles) : "Deactivated"}
          </p>
          {active && !hasPassword ? <p>No password yet</p> : null}
          {active && secondFactor ? <p>Two-step sign-in</p> : null}
          {isSelf ? (
            <p>This is you. Only another owner can change your access.</p>
          ) : null}
        </div>

        {isSelf || openPanel ? null : (
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {active ? (
              <>
                {hasPassword ? null : linkButton}
                <Button
                  variant="outline"
                  aria-label={`Change access of ${name}`}
                  onClick={() => open("access")}
                >
                  Change access
                </Button>
                {hasPassword ? linkButton : null}
                {secondFactor && canLetOwnersIn ? (
                  <Button
                    variant="outline"
                    aria-label={`Reset two-step sign-in of ${name}`}
                    onClick={() => open("second-factor")}
                  >
                    Reset two-step sign-in
                  </Button>
                ) : null}
                <Button
                  variant="outline"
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
                {...blocked}
                aria-label={`Reactivate ${name}`}
                onClick={() => void change({ roles, active: true })}
              >
                Reactivate
              </Button>
            )}
          </div>
        )}
        {isSelf || openPanel ? null : (
          <p
            id={BLOCKED_REASON_ID}
            role="status"
            className="text-muted-foreground empty:absolute"
          >
            {blockedReason}
          </p>
        )}
      </Panel>

      {openPanel === "access" ? (
        <Panel>
          <AccessForm
            name={name}
            roles={roles}
            onSubmit={(chosen: StaffRole[]) =>
              change({ roles: chosen, active })
            }
            {...frame}
          />
        </Panel>
      ) : null}

      {openPanel === "deactivate" ? (
        <ConfirmPanel
          title={`Deactivate ${name}?`}
          confirmLabel="Yes, deactivate"
          onConfirm={() => void change({ roles, active: false })}
          {...frame}
        >
          They are signed out everywhere at once and can&apos;t open the shop
          any more. What they recorded stays, with their name.
        </ConfirmPanel>
      ) : null}

      {openPanel === "second-factor" ? (
        <ConfirmPanel
          title={`Reset the two-step sign-in of ${name}?`}
          confirmLabel="Yes, reset"
          onConfirm={() => void onResetSecondFactor()}
          {...frame}
        >
          Do this when they lost their phone and their recovery codes. First
          make sure that you are really talking to them. They are signed out
          everywhere, and their password alone is then enough at the shop.
        </ConfirmPanel>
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
    </section>
  );
}

const toRoleText = (roles: StaffRole[]) =>
  roles.map((role) => ROLE_LABELS[role]).join(", ");
