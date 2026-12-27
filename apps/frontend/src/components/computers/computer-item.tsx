import { useRef, type ReactNode } from "react";
import { ConfirmPanel } from "@/components/forms/confirm-panel";
import { Button } from "@/components/ui/button";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { t } from "@/lib/i18n";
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

  const describeRemoval = (at: string) => {
    const time = formatShopTime(at, timeZone);

    return removedBy
      ? t("Removed {time} by {name}", { time, name: removedBy })
      : t("Removed {time} because the records came back from a backup", {
          time,
        });
  };

  return (
    <li
      ref={itemRef}
      aria-label={name}
      tabIndex={-1}
      className="flex flex-col gap-4 rounded-lg py-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      {...focusHandlers}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-lg font-semibold break-words">
            {name}
            {isCurrent ? `. ${t("You are using this one")}` : null}
          </p>
          <p className="mt-0.5 text-muted-foreground">
            {t("Registered {time} by {name}", {
              time: formatShopTime(registeredAt, timeZone),
              name: registeredBy,
            })}
            {removedAt ? `. ${describeRemoval(removedAt)}` : null}
          </p>
        </div>
        {removedAt || isConfirming ? null : (
          <Button
            variant="outline"
            aria-label={t("Remove {name}", { name })}
            onClick={() => onConfirm(true)}
          >
            {t("Remove")}
          </Button>
        )}
      </div>

      {isConfirming && !removedAt ? (
        <ConfirmPanel
          title={t("Remove {name}?", { name })}
          confirmLabel={t("Yes, remove")}
          blockedReason={blockedReason}
          className="bg-destructive-soft"
          onCancel={() => onConfirm(false)}
          onConfirm={onRemove}
        >
          {isCurrent
            ? t("You are using it, so you lose access too.")
            : t("Whoever is working on it loses access at once.")}{" "}
          {t("Nobody can work on it until an owner registers it again.")}
        </ConfirmPanel>
      ) : null}

      {outcome}
    </li>
  );
}
