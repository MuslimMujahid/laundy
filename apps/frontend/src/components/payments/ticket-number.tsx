import { Link } from "@tanstack/react-router";

type TicketNumberProps = {
  reference: string;
  /** Tickets can only be opened at the shop. */
  isLink: boolean;
};

export function TicketNumber({ reference, isLink }: TicketNumberProps) {
  return isLink ? (
    <Link
      to="/tickets/$reference"
      params={{ reference }}
      className="mx-2 rounded-sm font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {reference}
    </Link>
  ) : (
    <span className="mx-2 font-bold">{reference}</span>
  );
}
