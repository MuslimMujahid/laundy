import { useRef, type ReactNode } from "react";
import { ConfirmPanel } from "@/components/forms/confirm-panel";
import { Button } from "@/components/ui/button";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { t } from "@/lib/i18n";
import type { OwnedPromo } from "@/lib/services/api/promos/promos.api";
import { describePromoDays, describeTerms } from "@/lib/utils/promo";
import { formatShopTime } from "@/lib/utils/shop-time";

/** Behind the name. Those that are over have their own list. */
const STATE_LABELS: Record<
  Exclude<OwnedPromo["state"], "over">,
  () => string
> = {
  running: () => t("running"),
  planned: () => t("not started yet"),
};

type PromoItemProps = {
  promo: OwnedPromo;
  timeZone: string;
  isConfirming: boolean;
  /** Why nothing can be sent right now, or null. */
  blockedReason: string | null;
  /** What became of the last attempt to end it. */
  outcome: ReactNode;
  onConfirm: (isConfirming: boolean) => void;
  onEnd: () => void;
};

export function PromoItem({
  promo,
  timeZone,
  isConfirming,
  blockedReason,
  outcome,
  onConfirm,
  onEnd,
}: PromoItemProps) {
  const { name, state, createdAt, createdBy, endedAt, endedBy } = promo;
  const itemRef = useRef<HTMLLIElement>(null);
  const focusHandlers = useFocusRecovery(itemRef);
  const isOver = state === "over";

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
            {state === "over" ? null : (
              <span className="font-medium text-muted-foreground">
                , {STATE_LABELS[state]()}
              </span>
            )}
          </p>
          <p className="break-words">{describeTerms(promo)}</p>
          <p className="text-muted-foreground">
            {[
              describePromoDays(promo),
              t("Made by {name}, {time}", {
                name: createdBy,
                time: formatShopTime(createdAt, timeZone),
              }),
              ...(endedAt
                ? [
                    t("Ended by {name}, {time}", {
                      name: endedBy ?? t("Someone"),
                      time: formatShopTime(endedAt, timeZone),
                    }),
                  ]
                : []),
            ].join(". ")}
          </p>
        </div>
        {isOver || isConfirming ? null : (
          <Button
            variant="outline"
            aria-label={t("End {name}", { name })}
            onClick={() => onConfirm(true)}
          >
            {t("End")}
          </Button>
        )}
      </div>

      {isConfirming && !isOver ? (
        <ConfirmPanel
          title={t("End {name}?", { name })}
          confirmLabel={t("Yes, end it")}
          blockedReason={blockedReason}
          className="bg-destructive-soft"
          onCancel={() => onConfirm(false)}
          onConfirm={onEnd}
        >
          {t(
            "New orders can't get it any more, and it can't be started again. Orders that already have it keep their discount.",
          )}
        </ConfirmPanel>
      ) : null}

      {outcome}
    </li>
  );
}
