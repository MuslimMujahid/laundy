import { singlePress } from "@/components/forms/single-press";
import { Button } from "@/components/ui/button";
import type { NextStep } from "./next-step";
import type { CollectionWork } from "./ticket-collection";
import type { PaymentWork } from "./ticket-payment";
import type { LineWork } from "./ticket-progress";
import { StepBand } from "./work-card";
import { t } from "@/lib/i18n";

const DETAIL_ID = "next-step-detail";

type NextStepBandProps = {
  step: NextStep;
  isOnline: boolean;
  lineWork: LineWork;
  payment: PaymentWork;
  collection: CollectionWork;
};

/** The one thing to do now, with its button for whoever may do it. */
export function NextStepBand({
  step,
  isOnline,
  lineWork,
  payment,
  collection,
}: NextStepBandProps) {
  const button = () => {
    if (step.kind === "service") {
      const { line } = step;
      const isNew = line.progress === "received";

      return lineWork.canChange ? (
        <Button
          key="service"
          variant="tag"
          focusableWhenDisabled
          disabled={lineWork.blockedReason !== null}
          aria-describedby={DETAIL_ID}
          {...singlePress(
            () =>
              void lineWork.save({
                lineId: line.id,
                change: isNew ? "start" : "finish",
                expectedRevision: line.revision,
              }),
          )}
        >
          {isNew ? t("Start") : t("Finish")} {line.label}
        </Button>
      ) : null;
    }

    return step.kind === "collection" && collection.isAllowed ? (
      <Button
        key="collection"
        variant="tag"
        autoFocus={collection.wasCancelled}
        focusableWhenDisabled
        disabled={!isOnline}
        aria-describedby={DETAIL_ID}
        {...singlePress(collection.ask)}
      >
        {t("Start collection")}
      </Button>
    ) : null;
  };

  const next = button();

  // Customers may also pay before their laundry is ready.
  const paymentButton = payment.isOpen ? (
    <Button
      key="payment"
      variant={step.kind === "payment" ? "tag" : "on-primary"}
      autoFocus={payment.wasCancelled}
      focusableWhenDisabled
      disabled={!isOnline}
      aria-describedby={DETAIL_ID}
      {...singlePress(payment.ask)}
    >
      {t("Record payment")}
    </Button>
  ) : null;

  return (
    <StepBand title={step.title} detail={step.detail} detailId={DETAIL_ID}>
      {paymentButton || next ? (
        <>
          {paymentButton}
          {next}
        </>
      ) : null}
    </StepBand>
  );
}
