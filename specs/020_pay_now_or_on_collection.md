# Pay now or on collection

Status: Approved on 27 December 2026. The project owner described how a laundry shop in Indonesia does it, and settled that staff may cancel, that there is one bag per order, and that the bag paper has prices. The other answers below are the recommended ones, under the standing agreement  
Owner: Shop owner for the money and the papers, product and security for who may cancel (roles proposed in the [implementation plan](../docs/IMPLEMENTATION_PLAN.md))  
Context: Requirements: [PAY-01, NOTA-01, EXC-01, IN-01, MSG-01](../docs/PRD.md). Records: [data model §4](../docs/DATA_MODEL.md). Changes [001](001_ticket_intake.md), [004](004_record_payment.md), [007](007_corrections_and_cancellation.md), [015](015_payment_method_and_daily_summary.md), [017](017_whatsapp_messages.md) and [018](018_nota.md).

Until now staff saved a ticket first and recorded a payment on the page that followed, copied the number onto the bag by hand, and needed the owner to cancel an order. A paid order couldn't be cancelled at all. This replaces "Only the owner at the shop may correct or cancel an unpaid, uncollected order", "Block a paid cancellation" and "Refund handling is deferred" in EXC-01, and the separate step for a payment at drop-off in spec 004.

## Goal and scope

- User and job: Counter staff take in an order, ask whether the customer pays now or on collection, and give the customer and the bag a paper that says which it was.
- Observable outcome: One press saves the ticket with its payment and opens the print window with two papers, both saying "LUNAS" or "BELUM LUNAS". Counter staff can cancel an order without the owner, who sees every refund afterwards.
- In scope:
  - "When do they pay?" on a new ticket, with the method and photo of spec 015 for "Now".
  - A paper for the bag beside the nota, printing both after saving, and printing either one again.
  - Cancelling by counter staff, also of a paid order that wasn't collected, with how the money went back.
  - Refunds in the payments of the day.
  - One WhatsApp message instead of two for an order that is paid at drop-off.
- Out of scope: Several bags per order, part payments and deposits, giving back a part, refunds after collection, correcting a paid order, a WhatsApp message about a cancellation, printing without the print window, and shops with phones, where the designated phone records payments and cancellations.

## Data model

| Field or state                    | Type and allowed values                             | Default, owner, and lifetime                                                                                                       |
| --------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `cancellation.refundMethod` (new) | `cash`, `transfer` or empty                         | Set exactly when the ticket had a payment. Never changed. Cancellations from before this are of unpaid tickets, so theirs is empty |
| `payment.actionId`                | Any action of the ticket                            | For a payment at drop-off this is the `ticket.create` action, so there is one action for both                                      |
| The refund                        | Not stored. The whole amount of the payment         | Worked out by the API                                                                                                              |
| The papers                        | Made in the browser from the ticket, as in spec 018 | Not stored. Whether they were printed isn't either                                                                                 |

The payment of a cancelled ticket stays as it was. Existing tickets are unchanged.

### API

| Request                                | Allowed session                                          | Change                                                                                                                                                       |
| -------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /tickets`                        | As in spec 001. With a payment only in a web-only shop   | Optional `payment: { amountIdr, method, photo?, missingPhotoReason? }`, by the rules of spec 015. An amount other than the total gets `400`                  |
| `POST /tickets/:ticketId/cancellation` | `shop` context, `counter` or `owner`, in a web-only shop | Optional `refundMethod`. A paid ticket without it gets `409 ALREADY_PAID`, an unpaid one with it `400`. During a hold anyone but an owner gets `409 ON_HOLD` |
| `GET /payments/daily`                  | As in spec 015                                           | Adds `refundTotal`, `refundMethods`, `refunds`, and `refundMethods` for each staff member. Outside the shop the reasons are left out                         |

## Invariants

- A ticket and its payment at drop-off are saved together, or neither is.
- Sending the same save again, at once or much later, makes no second ticket and no second payment.
- The papers say "LUNAS" only for a payment that the server has confirmed.
- The paper for the bag never has the phone number, because other customers can read it.
- A paid ticket is never cancelled without a record of who gave the money back, how and why.
- A ticket is cancelled or collected, never both.
- Corrections stay with the owner, and a paid ticket can't be corrected.

## Edge cases and open decisions

| Starting condition or event                                         | Expected behavior                                                                                                                                   | Decision owner if unresolved        |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Nobody asked the customer                                           | Neither answer is chosen beforehand, and the ticket can't be saved without one                                                                      | Settled with the recommendation     |
| "Now" is chosen                                                     | The button says "Rp54,000 received, save and print", so that pressing it confirms the amount                                                        | Settled with the recommendation     |
| The prices changed meanwhile                                        | Nothing is saved. The button has the new amount, and staff press it again                                                                           | As in spec 001                      |
| The photo can't be stored                                           | No ticket and no payment. Staff can try again                                                                                                       | Settled with the recommendation     |
| The reply is lost                                                   | "Outcome unknown", with advice not to ask for the money again. Once it is found, the papers come out                                                | Settled with the recommendation     |
| The page is reloaded after saving                                   | Nothing prints by itself, because it may have been printed already. "Print papers" is there                                                         | Settled with the recommendation     |
| The printer is out of paper, or there is none                       | "Save without printing". The page then says to write the number on the bag. "Print again" works at any time                                         | Settled with the recommendation     |
| The customer pays after the papers were printed                     | The old papers still say "BELUM LUNAS". Staff can print new ones. The screen counts, not the paper                                                  | Settled with the recommendation     |
| What is on the paper for the bag                                    | The number as large as it fits, the name, when it is due, the services with prices, the total, and "BELUM LUNAS" with "Tagih Rp…" in white on black | Prices settled by the project owner |
| Staff cancel an order on hold                                       | Refused. Someone may be disputing it, so the owner decides                                                                                          | Settled with the recommendation     |
| A colleague takes the money while a cancellation is being filled in | The cancellation is refused, and the page asks how the money went back. The reason that was typed stays                                             | Settled with the recommendation     |
| How the money went back                                             | Cash or transfer. QRIS can't send money back at the counter                                                                                         | Settled with the recommendation     |
| Staff cancel an order to keep its money                             | Laundy can't prevent it. The owner sees each refund with its person, time and reason, and "given back" and "left" beside the takings                | Shop owner, whether that is enough  |
| An order that was paid on an earlier day                            | The refund counts on the day on which the money went back, so more can go out than came in                                                          | Settled with the recommendation     |
| A customer whose order was cancelled                                | No WhatsApp message. They are at the counter, or staff call them                                                                                    | Settled with the recommendation     |

## Acceptance tests

Checks, in `apps/backend/test` and `apps/frontend/src/components`:

- **Intake:** `pay-at-intake.e2e-spec.ts`
- **Cancel:** `ticket-cancellation.e2e-spec.ts`
- **Form:** `tickets/intake.spec.tsx`
- **Papers:** `nota/print-papers.spec.tsx`
- **Order:** `tickets/ticket-corrections.spec.tsx`

| ID  | Given                                                                   | When                                                                                   | Then                                                                                          | Verification                     |
| --- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------- |
| A1  | An order that is paid in cash                                           | Staff save it                                                                          | One ticket, one payment of the total, one action                                              | Intake                           |
| A2  | An order without a payment                                              | Staff save it                                                                          | The ticket is unpaid                                                                          | Intake                           |
| A3  | A ticket paid at drop-off                                               | A second payment and two pickups are sent                                              | The payment is refused, and one pickup counts                                                 | Intake                           |
| A4  | An order paid by transfer or QRIS                                       | Staff save it with a photo, or with a reason                                           | Either is kept with the payment                                                               | Intake                           |
| A5  | A wrong amount, or a payment without a method, photo or reason          | It is sent                                                                             | `400`. No ticket, no payment, no photo                                                        | Intake                           |
| A6  | One save                                                                | It is sent three times at once, later again, and with another payment                  | One ticket and one payment. The changed one gets `409 ACTION_CONTENT_MISMATCH`                | Intake                           |
| A7  | Prices that changed after the total was quoted                          | A paid order is sent                                                                   | `409 RATES_CHANGED`, with no ticket, payment or photo                                         | Intake                           |
| A8  | The object storage is down                                              | A paid order with a photo is sent                                                      | No ticket. Once it is back, the same request works                                            | `photo-storage-down.e2e-spec.ts` |
| A9  | A customer who agreed to messages                                       | Their order is saved as paid                                                           | One message, which says "(lunas)"                                                             | `whatsapp-messages.e2e-spec.ts`  |
| A10 | An unpaid order                                                         | Counter staff cancel it with a reason                                                  | It is cancelled, with their name                                                              | Cancel                           |
| A11 | A paid order                                                            | Counter staff, or the owner, cancel it with how the money went back                    | It is cancelled, and the payment is still there                                               | Cancel                           |
| A12 | The same order                                                          | It is cancelled without that                                                           | `409 ALREADY_PAID`, and nothing changes                                                       | Cancel                           |
| A13 | An unpaid order                                                         | It is cancelled with a refund, or with QRIS as one                                     | `400`, and nothing changes                                                                    | Cancel                           |
| A14 | An order on hold                                                        | Counter staff cancel it, then the owner                                                | `409 ON_HOLD`, then it is cancelled. Counter staff can once the hold is settled               | Cancel                           |
| A15 | One cancellation of a paid order                                        | It is sent several times, and by a colleague                                           | One cancellation and one refund                                                               | Cancel                           |
| A16 | A ready, paid order                                                     | A pickup and a cancellation are sent at the same moment, over and over                 | Each time exactly one succeeds                                                                | Cancel                           |
| A17 | A day with payments and a refund                                        | The owner opens it at the shop, and elsewhere                                          | The refund with person, time and method. The reason only at the shop                          | `daily-payments.e2e-spec.ts`     |
| A18 | A new ticket                                                            | Staff choose nothing, "Now" with each method, "On collection", or change their mind    | It needs an answer, sends the payment with the total, or none. A shop with phones doesn't ask | Form                             |
| A19 | A rate change while a paid order is entered                             | Staff save it                                                                          | The button has the new amount, and that is what is sent                                       | Form                             |
| A20 | An unpaid and a paid order                                              | The paper for the bag is printed                                                       | "BELUM LUNAS" with the amount, and only "LUNAS"                                               | Papers                           |
| A21 | A customer with a phone number, and a shop with terms                   | The same                                                                               | Neither is on it                                                                              | Papers                           |
| A22 | A new ticket                                                            | It is saved, saved without printing, found after a lost reply, or found after a reload | One print window with both papers, none, one, none                                            | Form, Papers                     |
| A23 | An unpaid order                                                         | Counter staff open it                                                                  | They can cancel it, but not correct it                                                        | Order                            |
| A24 | A paid order, and one that is paid while the question is open           | Counter staff cancel it                                                                | The page asks how the money went back, and keeps the reason                                   | Order                            |
| A25 | A paid order                                                            | The owner opens it                                                                     | It can be cancelled, and the page says why it can't be corrected                              | Order                            |
| A26 | An order on hold                                                        | Counter staff open it                                                                  | No button, and the page says that the owner has to do it                                      | Order                            |
| A27 | A day on which more cash went out than came in                          | The owner opens it                                                                     | What came in, what was given back and the difference, by whom and why                         | `payments/payments.spec.tsx`     |
| A28 | A cancelled order that was paid                                         | Staff search for it                                                                    | "Given back" instead of "Paid"                                                                | `tickets/ticket-list.spec.tsx`   |
| A29 | Paper of 58 mm, 80 mm and A4, a long name and a number with five digits | Both papers are printed to a PDF                                                       | One page each, nothing cut off, and the black box is black                                    | Manual, with pictures            |
| A30 | A real receipt printer                                                  | Staff save an order                                                                    | Both papers come out, cut apart, and readable                                                 | Needs the shop's printer         |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md).
- Evidence for review, 27 December 2026: A1 to A28 **pass** in the backend and frontend tests, with every test of the other specs. 22 defects were planted one at a time, 9 in the backend and 13 on the pages, and a test failed each time.
  - The whole counter flow was also tried in Chromium on Linux with production builds and a copy of the development database, at 1280, 390 and 320 px: paying now and later, saving without printing, a lost reply, no connection, the keyboard alone, cancelling with a refund, a hold, the owner's day, and a shop with phones.
  - A29 **passes** in Chromium. At 58 mm everything on both papers is between 5 and 53.1 mm.
  - A30 is **not run**. Nobody has printed on a receipt printer yet.
  - Not checked: Firefox and Safari, a screen reader, and a real WhatsApp message.
  - The migration adds one empty column. In the development database it ran with 47 tickets and no cancellation, and changed none of them.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

- **Why one action.** Two requests could leave a paid customer with an unpaid ticket if the second one got lost. With one, a lost reply has one answer.
- **Why staff see the refund being recorded.** The question says that the owner sees it. That is the only safeguard against misuse, because the shop chose not to need the owner.
- **Two papers are two pages.** Whether a receipt printer cuts between them depends on its driver.
