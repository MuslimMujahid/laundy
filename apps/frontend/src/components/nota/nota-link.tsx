import { Link } from "@tanstack/react-router";
import { PrinterIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { buttonVariants } from "@/components/ui/button";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { cn } from "@/lib/utils/cn";
import { whyNoNota } from "./why-no-nota";

type NotaLinkProps = Parameters<typeof buttonVariants>[0] & {
  ticket: Pick<Ticket, "reference" | "cancellation" | "recovery">;
  className?: ComponentProps<"a">["className"];
};

/** Opens the nota. Nothing for a ticket that has none. */
export function NotaLink({ ticket, className, ...look }: NotaLinkProps) {
  if (whyNoNota(ticket) !== null) {
    return null;
  }

  return (
    <Link
      to="/tickets/$reference/nota"
      params={{ reference: ticket.reference }}
      search={true}
      className={cn(buttonVariants(look), className)}
    >
      <PrinterIcon aria-hidden="true" />
      Print nota
    </Link>
  );
}
