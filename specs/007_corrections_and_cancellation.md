# Corrections and cancellation on one connected computer

Status: Built on 26 December 2026. Approved the same day under the standing agreement to recommended answers, with the recommended answer to every open question  
Owner: Shop owner for the correction rules, product and security for AUTH-02 (roles proposed in the [implementation plan](../docs/IMPLEMENTATION_PLAN.md))  
Context: Stage 1 of the [implementation plan](../docs/IMPLEMENTATION_PLAN.md), check R5 and the cancelled tickets in R1 and R3. Requirements: [EXC-01, LATE-01, RATE-01, IN-01, AUTH-02](../docs/PRD.md). Records: [data model §§4 and 5](../docs/DATA_MODEL.md). Needs [006 Holds](006_holds.md) built first, which lets the owner open tickets at the shop.

Missing prerequisite for real use: a real way to verify that a session is at the shop. Today only a trial script marks it.

Names of endpoints, fields and error codes below are **proposed**.

**Changed on 27 December 2026 by [spec 020](020_pay_now_or_on_collection.md):** counter staff may cancel too, except while an order is on hold, and a paid order can be cancelled once its money went back. This replaces what is said below about who cancels, A7 for a cancellation, A12 for counter staff who cancel, and A17. Corrections are as described here.

## Goal and scope

- User and job: The owner needs to fix a mistake in an order, or call it off, without losing what was written before.
- Observable outcome: The owner at the shop corrects the name, phone number, promise or quantities of an unpaid, uncollected ticket, or cancels it, always with a reason. The history shows the values before and after.
- In scope:
  - Correcting the customer's name and phone number, the promise, and the quantity of each service.
  - New amounts at the rate from intake, with the old and new totals kept.
  - Cancelling a ticket, its Cancelled status, and its removal from the lists.
- Out of scope:
  - Adding or removing a service. The owner cancels the ticket, and staff take the order in again.
  - Changing a paid ticket, and refunds. EXC-01 settles them outside Laundy.
  - Undoing a cancellation.
  - Corrections in mobile and hybrid shops, where they go through the designated phone.

## Data model

| Field or state             | Type and allowed values                                                                                                     | Default, owner, and lifetime                                                                                                           |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `Ticket.revision`          | Integer from 1                                                                                                              | 1. Goes up with each correction, so that one based on an old page is refused                                                           |
| `Correction` (new)         | Shop scope, ticket, action ID, revision, reason of 1 to 200 characters, and name, phone, promise and total before and after | Written once with its action, never changed. Total before and after are always there; the others are kept even if they stayed the same |
| `LineCorrection` (new)     | Correction, line, quantity and amount before and after                                                                      | One per service whose quantity changed                                                                                                 |
| `Cancellation` (new)       | Shop scope, ticket, action ID, reason of 1 to 200 characters                                                                | At most one per ticket, never changed or deleted                                                                                       |
| `Ticket.cancelledAt`       | UTC instant, set exactly when the ticket has a `Cancellation`                                                               | Empty at intake. The database refuses a ticket that is both cancelled and collected                                                    |
| Ticket status (not stored) | Adds `cancelled`, which comes before every other status                                                                     | Worked out by the API                                                                                                                  |
| `Action.kind`              | Adds `ticket.correct` and `ticket.cancel`                                                                                   | As in spec 001. Actions still hold no customer details                                                                                 |

`Ticket` and `TicketLine` always hold the current values, so everything that reads them stays the same. The rate and unit price of a line never change. Existing tickets get revision 1 and are otherwise unchanged.

### API

| Request                                | Allowed session                             | Result                                                                                                                                                       |
| -------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /tickets/:ticketId/correction`   | `shop` context, `owner`, in a web-only shop | `200` with the ticket. Body: `{ actionId, membershipId, expectedRevision, reason, customerName, customerPhone?, promisedAt, lines: [{ lineId, quantity }] }` |
| `POST /tickets/:ticketId/cancellation` | `shop` context, `owner`, in a web-only shop | `200` with the ticket. Body: `{ actionId, membershipId, expectedRevision, reason }`                                                                          |

- A correction sends every value, changed or not. `lines` names every service of the ticket exactly once.
- Every ticket response adds `revision`, `corrections` (newest first) and `cancellation` or `null`.
- New codes, all with status 409: `CANCELLED` for any change to a cancelled ticket, and `TICKET_CHANGED` for an old revision. The existing `ALREADY_COLLECTED` and `ALREADY_PAID` apply too, checked in the order `CANCELLED`, `ALREADY_COLLECTED`, `ALREADY_PAID`, `TICKET_CHANGED`.
- A correction that changes nothing gets `400 BAD_REQUEST`.
- Names, phone numbers, quantities and totals follow the rules of spec 001. A changed promise must be in the future. An unchanged one may have passed.
- Locks, `membershipId`, action IDs, change times and the `404` for another shop's ticket work as in spec 005.

## Invariants

- Only an owner in a session at the shop corrects or cancels, and only while the ticket is unpaid and uncollected.
- No correction or cancellation exists without a reason and the values from before.
- A new amount always uses the rate copied at intake, never the current one. The total is the sum of the rounded lines.
- A cancelled ticket never changes again. It can't be paid, collected, worked on, held or corrected.
- A cancelled ticket's reference is never used again, and search still finds it.
- A correction doesn't change the progress of a service or the ready time.
- A payment always matches the total at the moment it is recorded.

## Edge cases and open decisions

| Starting condition or event                                      | Expected behavior                                                                                                                                             | Decision owner if unresolved                 |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Price of a corrected weight                                      | The rate from intake. Both totals stay in the history.                                                                                                        | Settled at approval. Was proposed in EXC-01  |
| Promise changes                                                  | Allowed with the owner's reason. The history keeps the original.                                                                                              | Settled at approval. Was proposed in LATE-01 |
| A late ticket gets a later promise                               | It is no longer overdue. The history shows who moved the promise, when and why.                                                                               | Settled at approval                          |
| The ticket is on hold as lost                                    | The name and phone number can't be corrected until the hold is settled, because a new number would make the phone check worthless. API returns `409 ON_HOLD`. | Settled at approval                          |
| The ticket is on hold for a dispute                              | It can be corrected, which may be how the dispute is settled. The hold stays open.                                                                            | Settled at approval                          |
| A ticket on hold is cancelled                                    | Allowed. The hold stays in the history as it was. Nothing can be collected.                                                                                   | Settled at approval                          |
| Laundry of a cancelled ticket                                    | The page says that Laundy no longer tracks it, and that the owner gives it back outside Laundy.                                                               | Settled at approval                          |
| Work has already started or finished                             | Both stay possible. The history keeps the work.                                                                                                               | Settled at approval                          |
| The customer wants a service added or removed                    | Cancel, then take the order in again.                                                                                                                         | Settled at approval                          |
| A payment and a correction or cancellation at once               | Whichever reaches the server first counts. A payment with the old total is refused, and so is a correction of a paid ticket.                                  | Settled in AUTH-02                           |
| Counter staff have the payment question open during a correction | The page shows the new total before they can confirm. A payment of the old total gets `400`.                                                                  | Settled in PAY-01                            |
| The reply is lost                                                | As for holds in spec 006. For a cancellation, the page says not to work on the laundry until this has been checked.                                           | As in spec 006                               |
| A remote owner                                                   | The API refuses with `403`. The remote view stays read-only.                                                                                                  | Settled in EXC-01                            |

## Acceptance tests

Trial data is that of [spec 001](001_ticket_intake.md): the ticket W-0001 for "Ibu Sari", with Cuci Setrika 3 kg at Rp7,000, Bed Cover 1 piece at Rp25,000, Setrika Saja 2 kg at Rp4,000, and a total of Rp54,000.

Checks:

- **API:** `apps/backend/test/ticket-corrections.e2e-spec.ts`
- **Page:** `apps/frontend/src/components/tickets/ticket-corrections.spec.tsx`
- **Browser:** manual steps against production builds of both apps, recorded with browser and OS

| ID  | Given                                                                           | When                                                                                                                              | Then                                                                                                                                                   | Verification             |
| --- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ |
| A1  | W-0001, unpaid, and a newer rate of Rp8,000/kg for Cuci Setrika                 | The owner corrects Cuci Setrika to 4 kg with a reason                                                                             | Its amount is Rp28,000 and the total Rp61,000. The history shows 3 kg to 4 kg, Rp54,000 to Rp61,000, the reason, the owner and the time                | Pass: API, Page, Browser |
| A2  | W-0001, unpaid                                                                  | The owner corrects the name, phone number and promise                                                                             | The page shows the new values, and the history the old ones. Search finds the new name and number, and no longer the old ones                          | Pass: API, Page          |
| A3  | A ticket at Rp7,050/kg                                                          | Its weight is corrected to 0.01 kg                                                                                                | The amount is Rp71                                                                                                                                     | Pass: API                |
| A4  | W-0001, unpaid                                                                  | A correction has no reason, no change, an unknown or missing service, a quantity of 0 or 1.5 pieces, or a new promise in the past | API returns `400` for each. The page explains what is wrong. Nothing changes                                                                           | Pass: API, Page          |
| A5  | A late ticket with a passed promise                                             | The owner corrects only the weight                                                                                                | It succeeds and the promise stays. The ticket is still overdue                                                                                         | Pass: API                |
| A6  | A late ticket                                                                   | The owner moves the promise to tomorrow                                                                                           | It leaves the Overdue list and stays in Unfinished                                                                                                     | Pass: API                |
| A7  | A paid ticket                                                                   | The owner opens it, and also sends a correction and a cancellation directly                                                       | The page offers neither and says why. API returns `409 ALREADY_PAID`                                                                                   | Pass: API, Page          |
| A8  | A collected ticket                                                              | A correction and a cancellation are sent                                                                                          | API returns `409 ALREADY_COLLECTED`                                                                                                                    | Pass: API                |
| A9  | W-0001 with one service finished                                                | The owner cancels it with a reason                                                                                                | It shows Cancelled with reason, owner and time, and offers no change. It is in none of the lists. Search for "sari" finds it as Cancelled, not overdue | Pass: API, Page, Browser |
| A10 | A cancelled ticket                                                              | Progress, payment, collection, a hold, a correction and a second cancellation are sent                                            | API returns `409 CANCELLED` for each, and nothing changes                                                                                              | Pass: API                |
| A11 | The highest reference was cancelled                                             | Staff take in the next order                                                                                                      | It gets the next reference, not the cancelled one                                                                                                      | Pass: API                |
| A12 | Counter staff, processing staff, a `remote` owner and a session without context | Each sends a correction and a cancellation                                                                                        | Every response is `403 FORBIDDEN`. An expired session gets `401 UNAUTHORIZED`. Nothing changes                                                         | Pass: API                |
| A13 | Shop A's ticket                                                                 | The owner of shop B, and of another shop of the same provider, sends both                                                         | All get `404 NOT_FOUND`, and nothing changes                                                                                                           | Pass: API                |
| A14 | Shops set to `mobile` and `hybrid`                                              | The owner sends both                                                                                                              | API returns `403 FORBIDDEN`                                                                                                                            | Pass: API                |
| A15 | Two pages opened at the same revision                                           | Both send a correction                                                                                                            | The second gets `409 TICKET_CHANGED`. The page says that nothing was saved and shows the ticket as it is now                                           | Pass: API, Page          |
| A16 | An unpaid ticket                                                                | A payment and a correction of the weight are sent at the same moment, 20 times over                                               | Each time exactly one succeeds. A payment always equals the total at that moment                                                                       | Pass: API                |
| A17 | An unpaid ticket                                                                | A payment and a cancellation are sent at the same moment, 20 times over                                                           | Each time exactly one succeeds. No cancelled ticket has a payment                                                                                      | Pass: API                |
| A18 | An unpaid ticket                                                                | The last service is finished while the ticket is cancelled, 20 times over                                                         | Either the finish comes first and both are in the history, or it gets `409 CANCELLED`. The ticket always ends cancelled                                | Pass: API                |
| A19 | The same correction, and the same cancellation                                  | Each is sent twice at the same moment, then once with other content                                                               | The repeats get `200` with one correction and one cancellation. The changed content gets `409 ACTION_CONTENT_MISMATCH`                                 | Pass: API                |
| A20 | A ticket on hold as lost                                                        | The owner corrects the phone number, and then only the weight                                                                     | The first gets `409 ON_HOLD`. The second succeeds, and the hold stays open                                                                             | Pass: API                |
| A21 | One person's open page                                                          | Someone else signs in, and a cancellation is sent from the first page                                                             | API returns `409 SESSION_CHANGED`, and nothing changes                                                                                                 | Pass: API                |
| A22 | The reply to a cancellation is lost, and then the ticket can't be loaded        | The owner looks at the page, then the connection returns                                                                          | It says "Outcome unknown", then shows Cancelled. There is one cancellation                                                                             | Pass: Page, Browser      |
| A23 | An open payment question on one page                                            | The total is corrected from another page, and staff confirm the old amount                                                        | The payment is refused, and the page shows the new total. There is no payment                                                                          | Pass: API, Page, Browser |
| A24 | An unpaid ticket                                                                | The owner corrects and then cancels it using only the keyboard                                                                    | Focus is always visible, and is on the result at the end. Cancelling asks for confirmation first                                                       | Pass: Browser            |
| A25 | A database error after the correction row is written                            | The transaction ends                                                                                                              | The ticket, its lines and its history are unchanged                                                                                                    | Pass: API                |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md), [backend guide](../apps/backend/AGENTS.md) and [frontend guide](../apps/frontend/AGENTS.md). Use the `add-backend-feature`, `add-api-query`, `add-form` and `handling-failures` skills.
  - `bun run lint:fix`
  - `bunx turbo run lint format:check check-types test build --ui=stream`
  - `bun run --cwd apps/backend test:e2e` (needs PostgreSQL)
- Evidence for review, 26 December 2026. A1 to A25 **pass**, as marked in the table. All tests of specs 001 to 006 still pass.
  - Browser checks ran in Chrome on Linux (WSL2) against production builds of both apps, with the owner and counter staff in two separate browsers, a temporary copy of the trial database and the reply-dropping proxy.
  - For A16 to A18, both orders occurred among the 20 rounds.
  - The migration was first tried on a copy of the trial database. Its 13 tickets were identical before and after, apart from the new columns.
  - 80 defects were planted, one at a time. The tests missed 7 at first. New or stricter tests now catch 5 of them. The other 2 change nothing that anyone can notice, because the page already blocks a form once its ticket was corrected.
  - An independent review found no backend defect. It found seven page defects, now fixed with tests. The most serious: staff who confirmed a payment on an order that was cancelled first weren't told to give the money back.
  - Testing also showed that a computer whose clock is set back kept showing, and checking against, old data. Every load now asks the server, whatever the clock says.
  - Not checked: a screen reader, and browsers other than Chrome.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

- **Why every value is sent.** The server compares them with the saved ticket under the lock, so the history can't miss a change that the page forgot to mention.
- **Confirm with the shop owner.** The answers on corrected weight, promise changes and lost tickets rest on the project owner's standing agreement to recommended answers. They are recorded in EXC-01 and LATE-01.
- **An attempt that arrives late.** If a correction is saved after the page said it wasn't, an open form stays open with what was typed since. It can't be sent, because it is based on old values.
