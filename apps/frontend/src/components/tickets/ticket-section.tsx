import { useRef, type ReactNode } from "react";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";
import { cn } from "@/lib/utils/cn";

type TicketSectionProps = {
  title: string;
  /** For a title that is clear from what is around it, except when read out. */
  isTitleHidden?: boolean;
  /** Beside the title. */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
};

/**
 * A part of the page that refreshes by itself. When a refresh removes what had
 * the keyboard focus, the focus moves here instead of to the top of the page.
 */
export function TicketSection({
  title,
  isTitleHidden = false,
  action,
  className,
  children,
}: TicketSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const focusHandlers = useFocusRecovery(sectionRef);

  return (
    <section
      ref={sectionRef}
      aria-label={title}
      tabIndex={-1}
      className={cn(
        "flex flex-col outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
        className,
      )}
      {...focusHandlers}
    >
      <div
        className={cn(
          "flex items-center justify-between gap-4 border-b px-4 py-3.5 lg:px-6",
          isTitleHidden && "sr-only",
        )}
      >
        <h2 className="min-w-0 font-semibold break-words">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
