import { useRef, type ReactNode } from "react";
import { singlePress } from "@/components/forms/single-press";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
  blockedReasonId: string;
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
  blockedReasonId,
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
      className="flex flex-col gap-4 rounded-lg py-5 outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
      {...focusHandlers}
    >
      <div className="flex flex-col gap-1">
        <p className="font-medium">
          {name}
          {isCurrent ? " · You are using this one" : null}
        </p>
        <p className="text-sm text-muted-foreground">
          Registered {formatShopTime(registeredAt, timeZone)} by {registeredBy}
        </p>
        {removedAt ? (
          <p className="text-sm">
            Removed {formatShopTime(removedAt, timeZone)}{" "}
            {removedBy
              ? `by ${removedBy}`
              : "because the records came back from a backup"}
          </p>
        ) : null}
      </div>

      {removedAt || isConfirming ? null : (
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          aria-label={`Remove ${name}`}
          onClick={() => onConfirm(true)}
        >
          Remove
        </Button>
      )}

      {isConfirming && !removedAt ? (
        <Alert>
          <AlertTitle>Remove {name}?</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <p>
              {isCurrent
                ? "You are using it, so you lose access too. "
                : "Whoever is working on it loses access at once. "}
              Nobody can work on it until an owner registers it again.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                autoFocus
                variant="outline"
                size="sm"
                onClick={() => onConfirm(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                focusableWhenDisabled
                disabled={blockedReason !== null}
                aria-describedby={blockedReasonId}
                {...singlePress(onRemove)}
              >
                Yes, remove
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : null}

      {outcome}
    </li>
  );
}
