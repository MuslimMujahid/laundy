import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Ticket } from "@/lib/services/api/tickets/tickets.api";
import { formatQuantity, formatRupiah } from "@/lib/utils/pricing";
import { formatShopTime } from "@/lib/utils/shop-time";

export function TicketDetails({ ticket }: { ticket: Ticket }) {
  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
        <dt className="text-muted-foreground">Customer</dt>
        <dd className="font-medium">{ticket.customerName}</dd>
        {ticket.customerPhone ? (
          <>
            <dt className="text-muted-foreground">Phone</dt>
            <dd>{ticket.customerPhone}</dd>
          </>
        ) : null}
        <dt className="text-muted-foreground">Promised for</dt>
        <dd>{formatShopTime(ticket.promisedAt, ticket.timeZone)}</dd>
        <dt className="text-muted-foreground">Taken in</dt>
        <dd>{formatShopTime(ticket.intakeAt, ticket.timeZone)}</dd>
      </dl>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Service</TableHead>
            <TableHead className="text-right">Quantity</TableHead>
            <TableHead className="text-right">Rate</TableHead>
            <TableHead className="text-right">Amount</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ticket.lines.map((line) => (
            <TableRow key={line.id}>
              <TableCell>{line.label}</TableCell>
              <TableCell className="text-right tabular-nums">
                {formatQuantity(line.quantity, line.unit)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatRupiah(line.unitPriceIdr)}/{line.unit}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatRupiah(line.amountIdr)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={3}>Total</TableCell>
            <TableCell className="text-right tabular-nums">
              {formatRupiah(ticket.totalIdr)}
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  );
}
