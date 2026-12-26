import { useRef, type ReactNode } from "react";
import { ConfirmPanel } from "@/components/forms/confirm-panel";
import { Button } from "@/components/ui/button";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import type { ShopComputer } from "@/lib/services/api/computers/computers.api";
import { formatShopTime } from "@/lib/utils/shop-time";

type ComputerItemProps = {
  computer: ShopComputer;
  timeZone: string;
  isConfirming: boolean;
  /** Why nothing can be sent right now, or null. */
  blockedReason: string | null;
  /** What became of the last attempt to remove it. */
  outcome: ReactNode;
  onConfirm: (isConfirming: boolean) => void;
  onRemove: () => void;
};

export function ComputerItem({
  computer: {
    name,
    registeredAt,
    registeredBy,
    removedAt,
    removedBy,
    isCurrent,
  },
  timeZone,
  isConfirming,
  blockedReason,
  outcome,
  onConfirm,
  onRemove,
}: ComputerItemProps) {
  const itemRef = useRef<HTMLLIElement>(null);
  const focusHandlers = useFocusRecovery(itemRef);

  return (
    <li
      ref={itemRef}
      aria-label={name}
      tabIndex={-1}
      className="flex flex-col gap-4 rounded-lg py-4 outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      {...focusHandlers}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-lg font-semibold break-words">
            {name}
            {isCurrent ? ". You are using this one" : null}
          </p>
          <p className="mt-0.5 text-muted-foreground">
            Registered {formatShopTime(registeredAt, timeZone)} by{" "}
            {registeredBy}
            {removedAt ? (
              <>
                . Removed {formatShopTime(removedAt, timeZone)}{" "}
                {removedBy
                  ? `by ${removedBy}`
                  : "because the records came back from a backup"}
              </>
            ) : null}
          </p>
        </div>
        {removedAt || isConfirming ? null : (
          <Button
            variant="outline"
            aria-label={`Remove ${name}`}
            onClick={() => onConfirm(true)}
          >
            Remove
          </Button>
        )}
      </div>

      {isConfirming && !removedAt ? (
        <ConfirmPanel
          title={`Remove ${name}?`}
          confirmLabel="Yes, remove"
          blockedReason={blockedReason}
          className="bg-destructive-soft"
          onCancel={() => onConfirm(false)}
          onConfirm={onRemove}
        >
          {isCurrent
            ? "You are using it, so you lose access too. "
            : "Whoever is working on it loses access at once. "}
          Nobody can work on it until an owner registers it again.
        </ConfirmPanel>
      ) : null}

      {outcome}
    </li>
  );
}
