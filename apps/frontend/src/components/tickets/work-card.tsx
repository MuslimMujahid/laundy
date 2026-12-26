import {
  CheckIcon,
  CircleHelpIcon,
  ClockIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import type { Answer } from "./ticket-answers";

const RESULTS: Record<Answer["result"], { icon: LucideIcon; color: string }> = {
  yes: { icon: CheckIcon, color: "text-success" },
  "not-yet": { icon: ClockIcon, color: "text-foreground" },
  no: { icon: XIcon, color: "text-destructive" },
  unknown: { icon: CircleHelpIcon, color: "text-destructive" },
};

/** Whether the order can go home. Side by side, or below each other. */
export function Answers({ answers }: { answers: Answer[] }) {
  return (
    <dl
      aria-live="polite"
      className="grid divide-y @2xl:grid-cols-3 @2xl:divide-x @2xl:divide-y-0"
    >
      {answers.map(({ question, result, answer, detail }) => {
        const { icon: Icon, color } = RESULTS[result];

        return (
          <div
            key={question}
            className="flex flex-wrap items-center gap-x-2 px-4 py-3 @2xl:block @2xl:px-6 @2xl:py-5"
          >
            <dt className="order-1 font-medium text-muted-foreground">
              {question}
            </dt>{" "}
            <dd
              className={cn(
                "contents text-lg font-bold @2xl:mt-1 @2xl:flex @2xl:items-center @2xl:gap-2 @2xl:text-xl",
                color,
              )}
            >
              <Icon
                aria-hidden="true"
                className="size-6 shrink-0 stroke-[2.75]"
              />
              <span className="order-2">{answer}</span>{" "}
            </dd>
            <dd className="order-3 basis-full pl-8 break-words @2xl:mt-1 @2xl:pl-0">
              {detail}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** A form or message below the answers, on white paper. */
export function WorkPart({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-col gap-5 border-t p-4 @2xl:p-6", className)}
      {...props}
    />
  );
}

type StepBandProps = Omit<ComponentProps<"div">, "title"> & {
  title: ReactNode;
  detail: ReactNode;
  detailId?: string;
  /** Buttons, the most important one last. */
  children?: ReactNode;
};

/** The next step, on petrol. */
export function StepBand({
  title,
  detail,
  detailId,
  children,
  ...props
}: StepBandProps) {
  return (
    <div
      className="surface-primary flex flex-col gap-4 px-4 py-5 @2xl:flex-row @2xl:items-center @2xl:gap-6 @2xl:px-6"
      {...props}
    >
      <div className="min-w-0 flex-1">
        <p className="text-xl font-bold break-words">{title}</p>
        <p id={detailId} className="mt-1 text-on-primary-soft">
          {detail}
        </p>
      </div>
      {children ? <BandButtons>{children}</BandButtons> : null}
    </div>
  );
}

/** Below each other in a narrow space, with the most important one on top. */
export function BandButtons({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col-reverse gap-3 @2xl:flex-row">{children}</div>
  );
}
