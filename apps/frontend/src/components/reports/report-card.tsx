import { ChevronDownIcon } from "lucide-react";
import { useId, type ReactNode } from "react";
import { t } from "@/lib/i18n";

type ReportCardProps = {
  title: string;
  /** What the numbers are, if the title can't say it all. */
  description?: string;
  children: ReactNode;
};

/** One question that the report answers. */
export function ReportCard({ title, description, children }: ReportCardProps) {
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 soft-card px-4 py-5 sm:px-6"
    >
      <div>
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

type HeadlineProps = { value: ReactNode; children?: ReactNode };

/** The number to see first, and what belongs to it. */
export function Headline({ value, children }: HeadlineProps) {
  return (
    <div>
      <p className="text-2xl font-bold tabular-nums">{value}</p>
      {children ? (
        <div className="text-muted-foreground">{children}</div>
      ) : null}
    </div>
  );
}

type RowProps = { label: string; detail?: string; value: string };

export function Row({ label, detail, value }: RowProps) {
  return (
    <li className="flex items-baseline justify-between gap-4 py-2.5">
      <span className="min-w-0 break-words">
        <span className="font-semibold">{label}</span>{" "}
        {detail ? (
          <span className="block text-sm text-muted-foreground">{detail}</span>
        ) : null}
      </span>{" "}
      <span className="shrink-0 text-right font-semibold tabular-nums">
        {value}
      </span>
    </li>
  );
}

/** What few owners need every time. Closed until they ask for it. */
export function MoreDetails({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <details className="group border-t pt-2">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <ChevronDownIcon
          aria-hidden="true"
          className="size-5 transition-transform group-open:rotate-180"
        />
        {label}
      </summary>
      {children}
    </details>
  );
}

const LISTED = {
  newest: (parts: { count: number; total: number }) =>
    t("The newest {count} of {total}", parts),
  oldest: (parts: { count: number; total: number }) =>
    t("The oldest {count} of {total}", parts),
  latest: (parts: { count: number; total: number }) =>
    t("The latest {count} of {total}", parts),
};

type ListedProps = {
  shown: number;
  total: number;
  /** Which ones they are. */
  order: keyof typeof LISTED;
};

/** Says so if the list has only some of them. */
export function Listed({ shown, total, order }: ListedProps) {
  return shown < total ? (
    <p className="py-2 text-sm text-muted-foreground">
      {LISTED[order]({ count: shown, total })}
    </p>
  ) : null;
}

export const countOrders = (count: number) =>
  count === 1 ? t("1 order") : t("{count} orders", { count });
