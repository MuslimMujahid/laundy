import type { NotaTicket } from "@/components/nota/nota";

/** The order of the examples in PRD section 4. */
export const exampleTicket: NotaTicket = {
  reference: "W-0123",
  customerName: "Ibu Sari",
  intakeAt: "2027-01-02T02:10:00.000Z",
  promisedAt: "2027-01-04T07:00:00.000Z",
  timeZone: "Asia/Jakarta",
  totalIdr: 54_000,
  discount: null,
  fee: null,
  pickup: null,
  delivery: null,
  lines: [
    {
      id: "wash",
      label: "Cuci Setrika",
      unit: "kg",
      quantity: 300,
      unitPriceIdr: 7000,
      amountIdr: 21_000,
    },
    {
      id: "bed",
      label: "Bed Cover",
      unit: "piece",
      quantity: 1,
      unitPriceIdr: 25_000,
      amountIdr: 25_000,
    },
    {
      id: "iron",
      label: "Setrika Saja",
      unit: "kg",
      quantity: 200,
      unitPriceIdr: 4000,
      amountIdr: 8000,
    },
  ],
  payment: { method: "cash", recordedAt: "2027-01-02T02:12:00.000Z" },
  collection: null,
};
