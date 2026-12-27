import { useLayoutEffect, useRef } from "react";
import { t } from "@/lib/i18n";
import type { StaffMember } from "@/lib/services/api/staff/staff.api";
import { cn } from "@/lib/utils/cn";
import { ROLE_LABELS } from "./staff-roles";

type StaffListProps = {
  staff: StaffMember[];
  ownMembershipId: string;
  openId: string | null;
  /** Whoever was open before the list came back. Gets the focus. */
  returnToId: string | null;
  onOpen: (membershipId: string) => void;
};

/** Everyone who works at the shop, or did. */
export function StaffList({
  staff,
  ownMembershipId,
  openId,
  returnToId,
  onOpen,
}: StaffListProps) {
  const listRef = useRef<HTMLUListElement>(null);

  useLayoutEffect(() => {
    if (returnToId) {
      listRef.current
        ?.querySelector<HTMLElement>(`[data-staff-id="${returnToId}"]`)
        ?.focus();
    }
  }, [returnToId]);

  return (
    <ul
      ref={listRef}
      aria-label={t("Everyone")}
      className="mx-4 divide-y overflow-hidden max-lg:soft-card lg:mx-0 lg:border-b"
    >
      {staff.map((member) => (
        <li key={member.membershipId}>
          <button
            type="button"
            data-staff-id={member.membershipId}
            aria-current={member.membershipId === openId || undefined}
            className="w-full cursor-pointer px-6 py-4 text-left hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-[current]:bg-tag-open"
            onClick={() => onOpen(member.membershipId)}
          >
            <span className="block font-bold break-words">{member.name}</span>{" "}
            <span
              className={cn(
                "mt-0.5 block text-sm",
                member.membershipId !== openId && "text-muted-foreground",
              )}
            >
              {describeAccess(member, member.membershipId === ownMembershipId)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function describeAccess(
  { active, roles, signIn }: StaffMember,
  isSelf: boolean,
): string {
  if (!active) {
    return t("Deactivated");
  }

  return [
    roles.map((role) => ROLE_LABELS[role]()).join(", "),
    ...(signIn === "no_password" ? [t("No password yet")] : []),
    ...(isSelf ? [t("This is you")] : []),
  ].join(". ");
}
