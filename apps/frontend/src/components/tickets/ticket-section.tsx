import { useRef, type ReactNode } from "react";
import { useFocusRecovery } from "@/lib/hooks/use-focus-recovery";

type TicketSectionProps = {
  title: string;
  children: ReactNode;
};

/**
 * A part of the page that refreshes by itself. When a refresh removes what had
 * the keyboard focus, the focus moves here instead of to the top of the page.
 */
export function TicketSection({ title, children }: TicketSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const focusHandlers = useFocusRecovery(sectionRef);

  return (
    <section
      ref={sectionRef}
      aria-label={title}
      tabIndex={-1}
      className="flex flex-col gap-4 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:ring-offset-8"
      {...focusHandlers}
    >
      <h2 className="text-lg font-medium">{title}</h2>
      {children}
    </section>
  );
}
