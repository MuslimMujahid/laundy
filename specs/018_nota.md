# Nota

Status: Approved on 26 December 2026. The project owner asked for a page that can be printed or saved as a PDF, for 58 mm receipt paper and for A4. The other answers below are the recommended ones, under the standing agreement  
Owner: Shop owner for what is on it, product and security for customer data (roles proposed in the [implementation plan](../docs/IMPLEMENTATION_PLAN.md))  
Context: Requirements: [NOTA-01, IN-01, PAY-01, OUT-01](../docs/PRD.md). Builds on [001 Online ticket intake](001_ticket_intake.md), [004 Record payment](004_record_payment.md) and [015 Payment method](015_payment_method_and_daily_summary.md). The message about a payment is in [017 WhatsApp messages](017_whatsapp_messages.md).

Until now a customer gets nothing in their hand: no list of what they brought, how the total was worked out, or whether it was paid. This replaces two statements: "Printing remains P1" in [PRD §2](../docs/PRD.md), as far as a nota is concerned, and receipts under "Out of scope" in spec 004.

Names of pages and texts below are **proposed**.

**Changed on 27 December 2026 by [spec 020](020_pay_now_or_on_collection.md):** the nota comes out by itself after a ticket is saved, together with a paper for the bag. It says "BELUM LUNAS" instead of "Belum dibayar".

## Goal and scope

- User and job: Counter staff give a customer something that shows what was taken in, what it costs, and whether it is paid.
- Observable outcome: "Print nota" on a ticket opens the print window of the browser with its nota. Staff print it there, or save it as a PDF.
- In scope: The button on a ticket that was just saved and on an open one, and a layout for narrow receipt paper and for wide paper.
- Out of scope: Printing without the print window, sending the nota on WhatsApp, a logo, and a tax invoice (faktur pajak).

## Data model

| Field or state | Type and allowed values                                                   | Default, owner, and lifetime                                                                                              |
| -------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| The nota       | Made in the browser from the ticket as `GET /tickets/by-reference` has it | Not stored. Each time it shows the ticket as it is then                                                                   |
| Its name       | "Nota" and the reference                                                  | The title of the page while the print window is open. Browsers suggest it as the name of a PDF. It never has a name in it |

Storage is unaffected: no migration and no new endpoint. Existing tickets have a nota too.

## Invariants

- The nota shows the prices and amounts saved with the ticket. Later prices never change it.
- It says "Lunas" only for a ticket with a recorded payment.
- It never shows the customer's phone number, a hold, a note, or what was corrected. Someone else may find the paper.
- Whoever may open a ticket at the shop may open its nota, and nobody else.
- Opening or printing it changes nothing on the ticket.

## Edge cases and open decisions

| Starting condition or event                 | Expected behavior                                                                                                                                   | Decision owner if unresolved                     |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Where staff find it                         | "Print nota" is with the other buttons of a ticket. It opens the print window at once, which shows the nota itself. There is no page with a preview | Settled by the project owner on 27 December 2026 |
| Which language                              | Indonesian, because customers read it. What is around it stays English                                                                              | Settled with the recommendation                  |
| Which paper                                 | Staff choose the printer and the paper in the print window. The nota fits the width it gets                                                         | Settled by the project owner: 58 mm and A4       |
| Not paid yet                                | "BELUM LUNAS", with the time at which that was confirmed, because it can be paid later                                                              | Settled with the recommendation                  |
| Paid                                        | "Lunas", with the method and the time. Without the method if nobody was asked for it                                                                | Settled with the recommendation                  |
| Collected                                   | The time of the handover, and no more "bring this nota"                                                                                             | Settled with the recommendation                  |
| Corrected or paid after it was printed      | A new print shows how it is now. The old paper isn't tracked                                                                                        | Settled with the recommendation                  |
| Cancelled                                   | No nota and no button. If it was cancelled a moment ago, nothing is printed and the page says why                                                   | Settled with the recommendation                  |
| Not checked since a backup was restored     | The same, because it may have been paid since. An owner checks the ticket first                                                                     | Settled with the recommendation                  |
| Disconnected, or the server gives no answer | Every press asks the server for the ticket and the texts first. Without both, nothing is printed and the page says so                               | Settled with the recommendation                  |
| A lost ticket                               | A nota shows the reference, so it counts as the copy of the ticket that [spec 006](006_holds.md) accepts as proof                                   | Settled in [EXC-01](../docs/PRD.md)              |
| The shop's address, phone number, and terms | On it once an owner has filled them in, see [spec 019](019_shop_details.md)                                                                         | Settled by the project owner on 27 December 2026 |

## Acceptance tests

| ID  | Given                                                    | When                                   | Then                                                                                                                                   | Verification                                                          |
| --- | -------------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| A1  | An unpaid ticket with 3.5 kg at Rp7,000 and a piece      | Staff print its nota                   | Shop, reference, name, both times, each service as "3,5 kg × Rp7.000" with its amount, the total, "BELUM LUNAS"                        | `apps/frontend/src/components/nota/print-papers.spec.tsx`             |
| A2  | The same ticket, paid by QRIS                            | The same                               | "Lunas", "QRIS" and the time                                                                                                           | Same file                                                             |
| A3  | A payment without a method                               | The same                               | "Lunas" and the time                                                                                                                   | Same file                                                             |
| A4  | A collected ticket                                       | The same                               | The time of the handover, and nothing about bringing the nota                                                                          | Same file                                                             |
| A5  | A ticket with a phone number and a hold                  | The same                               | Neither is on the page                                                                                                                 | Same file                                                             |
| A6  | A cancelled ticket, and one that is unchecked            | Staff want to print                    | No button. If that happened a moment ago, no print window, and the reason                                                              | Same file                                                             |
| A7  | The connection is lost, or the server gives no answer    | Staff want to print                    | The button is off, or no print window and the page says why. A second press works once the server answers                              | Same file                                                             |
| A8  | The server is slow, and staff go on to another ticket    | The answer comes                       | No print window                                                                                                                        | Same file                                                             |
| A9  | A ticket                                                 | Staff press "Print nota" twice quickly | The print window opens once, with the nota. Afterwards the page is as before                                                           | Same file                                                             |
| A10 | A ticket that was just saved, and an open ticket         | Staff look for the nota                | The open one has "Print nota" with the other buttons, the saved one "Print again" for both papers. Not a cancelled or unchecked ticket | `intake.spec.tsx`, `ticket-view.spec.tsx` and `ticket-holds.spec.tsx` |
| A11 | Someone without access to the shop                       | They open a ticket                     | The same refusal as on every page of the shop, so no button                                                                            | Manual                                                                |
| A12 | Paper of 58 mm, 80 mm and A4                             | The page is printed to a PDF           | One page, only the nota, nothing cut off                                                                                               | Manual, with pictures                                                 |
| A13 | A real receipt printer                                   | Staff print                            | It is readable and the width fits                                                                                                      | Needs the shop's printer                                              |
| A14 | A colleague took the payment after the ticket was opened | Staff press "Print nota"               | The nota says "Lunas"                                                                                                                  | `print-papers.spec.tsx`                                               |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md).
- Evidence for review, 27 December 2026, after the page with a preview was replaced by the button: A1 to A10 and A14 **pass** in the frontend tests. Rules of the button were broken on purpose, and a test failed every time.
- A11 **passed** for the page there was before. The button is on the ticket itself, which has the same check.
- A12 **passes** in Chromium: only the nota is on the paper at 58 mm and on A4 both ways, for an open ticket and one that was just saved, on one page. With terms of the greatest length it takes two sheets of A4. At 58 mm everything is between 5 and 53.1 mm. The button works with only a keyboard, and keeps the focus.
- A13 is **not run**. Nobody has printed on a receipt printer yet, so how dark and sharp the text is there, and what its driver does with the empty paper below, is unknown.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

- Most receipt printers for 58 mm paper print a width of about 48 mm, so the nota keeps 5 mm free on both sides.
- A nota isn't a tax invoice. If the shop has to charge PPN, that needs a decision and a spec of its own.
