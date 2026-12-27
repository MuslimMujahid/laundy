# Record full payment on one connected computer

Status: Built. Approved on 25 December 2026, with the recommended answer to every open question  
Owner: Shop owner for shop rules, product and security for AUTH-02 (roles proposed in the [implementation plan](../docs/IMPLEMENTATION_PLAN.md))  
Context: Stage 1 of the [implementation plan](../docs/IMPLEMENTATION_PLAN.md), the payment part of checks R4, W1 and W2. Requirements: [PAY-01, AUTH-02, WEB-02, SEC-01](../docs/PRD.md). Records: [data model §§3, 4 and 5](../docs/DATA_MODEL.md). Builds on [001 Ticket intake](001_ticket_intake.md) and [002 Service progress](002_service_progress.md). [005 Collection](005_collection.md) depends on this spec.

Today a ticket shows its total, but nothing says whether the customer has paid. Payment itself happens outside Laundy, for example in cash.

Names of endpoints, fields and error codes below are **proposed**.

**Changed on 27 December 2026 by [spec 020](020_pay_now_or_on_collection.md):** a payment at drop-off is saved together with the ticket, instead of on the page that follows. That page no longer offers "Record payment", so A2 no longer applies. A payment is still never undone by itself, but it goes back when the whole order is cancelled.

## Goal and scope

- User and job: Counter staff need to record that a customer paid in full, at drop-off or later, so that nobody asks for the money again.
- Observable outcome: The ticket shows Paid, with the amount, who recorded it and when. A lost reply or a second attempt never creates a second payment.
- In scope:
  - Recording one full payment, from the ticket page or right after intake.
  - Paid or Unpaid on the ticket page, and the payment in the ticket's history.
  - The shop's setup (web, mobile or hybrid). Only a web-only shop may record payments through the server.
  - Recovery after a lost reply, including after a reload.
- Out of scope:
  - Collection, covered by spec 005.
  - Deposits, partial payments, refunds, payment method, transfer reference and receipts. PAY-01 excludes them or doesn't require them. The payment method and the receipt were added later, in [015](015_payment_method_and_daily_summary.md) and [018](018_nota.md).
  - Corrections, cancellation and holds under EXC-01. No spec covers them yet.
  - Payment status in the lists and search results of spec 003.
  - Changing a shop's setup, designated phones, assignments and their generation numbers.

## Data model

| Field or state               | Type and allowed values                                         | Default, owner, and lifetime                                                                                                                                   |
| ---------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Shop.operatingMode`         | `web`, `mobile` or `hybrid`                                     | Required, with no default, so that every new shop must choose. Written by the trial script. No endpoint changes it. The migration sets existing shops to `web` |
| `Payment` (new)              | Shop scope, ticket, action ID, `amountIdr`                      | At most one per ticket. Written once with its `Action`, then never changed or deleted. Staff member, session and time come from the action                     |
| Payment status (not stored)  | Paid if the ticket has a payment, otherwise Unpaid              | Worked out by the API. Separate from the ticket's progress                                                                                                     |
| `Action.kind`                | Adds `ticket.pay`                                               | As in spec 001                                                                                                                                                 |
| Pending payment ID (browser) | `{ shopId, ticketId, reference, actionId }` in `sessionStorage` | Written before the request is sent. Kept through a reload. Removed once the page has shown the outcome. Never holds a name, phone number or amount             |

The migration adds one column and one table. Existing tickets become Unpaid and are otherwise unchanged. All shops so far are trial shops with no phones, so `web` is correct for them.

The data model also gives a payment an assignment generation. It is left out, because no phone can hold this authority yet. **The spec that lets a phone record payments must add it first.**

### API

| Request                           | Allowed session                               | Result                                                                             |
| --------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------- |
| `POST /tickets/:ticketId/payment` | `shop` context, `counter`, in a web-only shop | `200` with the ticket. Body: `{ actionId, membershipId, amountIdr }`               |
| `GET /shop-session`               | As in spec 001                                | Adds `operatingMode`, so that the page can explain why a payment can't be recorded |

- Every ticket response adds `payment`: the amount, staff name and time, or `null`.
- `amountIdr` is the amount that staff confirmed. If it isn't the ticket's total, the API returns `400 BAD_REQUEST` and records nothing.
- A ticket that is already paid returns the new code `ALREADY_PAID` with status 409. The page then loads the ticket and shows the existing payment.
- A `mobile` or `hybrid` shop gets `403 FORBIDDEN`.
- `membershipId`, `SESSION_CHANGED`, `ACTION_CONTENT_MISMATCH` and the `404` for another shop's ticket work as in specs 001 and 002.
- `GET /actions/:actionId` already finds a payment after a lost reply.

### Recording a payment

In one PostgreSQL transaction:

1. Check the person, role and session context, and lock the shop's row.
2. Look for the action ID. If the content matches, return the ticket as it is now. If not, return `ACTION_CONTENT_MISMATCH`.
3. Check that the shop is web-only, that the ticket is unpaid, and that the amount is its total.
4. Save the action and the payment.

The change time follows spec 002: always later than the ticket's previous change. Later progress changes must count the payment as a previous change too.

## Invariants

- A ticket has at most one payment, always for its full total. The database enforces the first part with a unique key.
- Recording a payment never changes progress, ready time, price or promise. Changing progress never changes the payment.
- No request changes or removes a payment.
- Only counter staff in a session at the shop can record one. Being the owner alone isn't enough.
- The page says Paid only after the server has confirmed it.
- While an outcome is unknown, the page offers no way to record that payment as a new one.
- Nothing is recorded or queued while the browser is offline.

## Edge cases and open decisions

| Starting condition or event                                                               | Expected behavior                                                                                                                                           | Decision owner if unresolved                                                 |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| May the server approve payments in a web-only shop?                                       | Yes. The server checks the counter role, the session at the shop and the ticket in one transaction. This decides nothing for mobile or hybrid shops.        | Settled at approval                                                          |
| Staff record a payment that wasn't received                                               | There is no undo. Staff keep the laundry, and the owner settles it outside Laundy.                                                                          | Settled at approval                                                          |
| Staff press "Record payment"                                                              | Ask "Have you received Rp54,000 in full?" before sending. Cancel sends nothing.                                                                             | Proposed here, because a payment can't be undone                             |
| Customer pays at drop-off                                                                 | The page shown after saving a ticket offers "Record payment" too. Paying is a separate step, so a failed payment never puts the saved ticket in doubt.      | Payment at drop-off is settled in PAY-01; the separate step is proposed here |
| Two tabs record payment for one ticket                                                    | One succeeds. The other gets `409 ALREADY_PAID` and shows who recorded it and when.                                                                         | Settled in AUTH-02                                                           |
| Reply is lost, and the payment was recorded                                               | Look up the action. Show Paid without asking for the money again.                                                                                           | Proposed in WEB-02                                                           |
| Reply and lookup are both lost                                                            | Say "Outcome unknown" and offer only "Check again". A reload brings the same message back.                                                                  | Proposed in WEB-02                                                           |
| Staff leave the ticket before the outcome is known, or reload the page shown after saving | The New ticket and Tickets pages say "Check a payment" and link to the ticket, in the same tab. The payment's ID is kept until staff have seen the outcome. | Added while building                                                         |
| Replies to two changes arrive in the wrong order                                          | The page keeps the newer ticket, so Paid never turns back into Unpaid.                                                                                      | Added while building                                                         |
| Lookup finds nothing                                                                      | Say that the payment wasn't recorded, and allow it again with the same action ID.                                                                           | Proposed in WEB-02                                                           |
| Ticket total is Rp0, which rounding allows for tiny quantities                            | It still has to be recorded as paid before collection, with the amount Rp0.                                                                                 | Proposed here, so that collection has one rule                               |
| A service on a paid ticket is reopened                                                    | The payment stays.                                                                                                                                          | Settled in FLOW-01                                                           |
| Processing-only staff open the ticket                                                     | Show Paid or Unpaid, without a button.                                                                                                                      | Proposed here                                                                |
| Shop is mobile or hybrid                                                                  | Show no button, and say that payments are recorded on the designated phone.                                                                                 | Settled for mobile in PRD §3; proposed for hybrid in AUTH-02                 |
| Someone else signs in, and the first person's page is used                                | Record nothing and clear the page.                                                                                                                          | Settled in spec 002                                                          |

## Acceptance tests

Trial data is that of [spec 001](001_ticket_intake.md): the ticket W-0001 for "Ibu Sari", with a total of Rp54,000.

Checks:

- **API:** `apps/backend/test/ticket-payment.e2e-spec.ts`
- **Unit:** `apps/backend/src/modules/tickets/services/record-payment.service.spec.ts`
- **Page:** `apps/frontend/src/components/tickets/ticket-payment.spec.tsx`
- **Browser:** manual steps against production builds of both apps, recorded with browser and OS. Lost replies use [drop-reply-proxy.mjs](../scripts/drop-reply-proxy.mjs)

| ID  | Given                                                                                                      | When                                                                                     | Then                                                                                               | Verification             |
| --- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------ |
| A1  | An unpaid ticket that nobody has started                                                                   | Counter staff record payment and confirm Rp54,000                                        | The ticket shows Paid, Rp54,000, the staff member and the time. Its status is still Received       | Pass: API, Page, Browser |
| A2  | The page shown right after saving a ticket                                                                 | Counter staff record payment there                                                       | It shows Paid. There is still one ticket and now one payment                                       | Pass: Page, Browser      |
| A3  | A paid ticket                                                                                              | Processing staff start, finish and reopen a service                                      | Each change succeeds, and the payment is unchanged                                                 | Pass: API                |
| A4  | A paid ticket                                                                                              | Counter staff open it                                                                    | It shows Paid and has no "Record payment" button                                                   | Pass: Page               |
| A5  | An unpaid ticket open in two tabs                                                                          | Both record payment at the same moment, with different action IDs                        | One gets `200`, the other `409 ALREADY_PAID`. The database has one payment                         | Pass: API                |
| A6  | An unpaid ticket                                                                                           | The same payment request is sent twice at the same moment                                | Both get `200` with the same payment. The database has one payment and one payment action          | Pass: API                |
| A7  | A recorded payment                                                                                         | Its action ID is sent for another ticket                                                 | API returns `409 ACTION_CONTENT_MISMATCH`, and the other ticket is still unpaid                    | Pass: API                |
| A8  | An unpaid ticket of Rp54,000                                                                               | Requests are sent with Rp53,999, Rp54,001, Rp0 and no amount                             | Each gets `400 BAD_REQUEST`, and the ticket is still unpaid                                        | Pass: API                |
| A9  | Processing-only staff, an at-shop owner with no other role, a `remote` owner and a session without context | Each sends a payment request                                                             | Every response is `403 FORBIDDEN`. An expired session gets `401 UNAUTHORIZED`. There is no payment | Pass: API                |
| A10 | A payment request recorded by counter staff                                                                | Processing-only staff replay it with their own `membershipId`                            | API returns `403 FORBIDDEN`                                                                        | Pass: API                |
| A11 | Shop A's unpaid ticket                                                                                     | Counter staff of shop B, and of another shop of the same provider, send a payment for it | Both get `404 NOT_FOUND`, and the ticket is still unpaid                                           | Pass: API                |
| A12 | A shop set to `mobile`, and one set to `hybrid`                                                            | Counter staff open a ticket, and also send the request directly                          | The page has no button and names the designated phone. The API returns `403 FORBIDDEN`             | Pass: API, Page          |
| A13 | One person's open ticket page                                                                              | Someone else signs in from another window, and payment is confirmed on the first page    | API returns `409 SESSION_CHANGED`, the ticket is still unpaid, and the page clears                 | Pass: API, Page, Browser |
| A14 | The payment commits, but its reply is lost                                                                 | The page looks up the action                                                             | It shows Paid without another request to record it. The database has one payment                   | Pass: Page, Browser      |
| A15 | The payment commits, but its reply and the lookup are lost                                                 | Staff reload the page while the lookup still fails                                       | It says "Outcome unknown" and offers only "Check again". Once the lookup works, it shows Paid      | Pass: Page, Browser      |
| A16 | The payment request never reaches the server                                                               | The lookup finds nothing, and staff record payment again                                 | The second request has the same action ID. The database has one payment                            | Pass: Page               |
| A17 | An open ticket page                                                                                        | The browser goes offline, then online again                                              | While offline the button is disabled with the reason. Nothing is sent on reconnect                 | Pass: Page, Browser      |
| A18 | A database error after the payment row is written                                                          | The transaction ends                                                                     | There is no payment and no action                                                                  | Pass: API                |
| A19 | The question "Have you received Rp54,000 in full?"                                                         | Staff cancel                                                                             | Nothing is sent, and the ticket is still unpaid                                                    | Pass: Page               |
| A20 | The same question                                                                                          | Staff double-click the confirm button, or hold Enter                                     | One request is sent                                                                                | Pass: Page, Browser      |
| A21 | A server clock set back before the payment is recorded                                                     | Payment is recorded, then a service is started                                           | The payment is later than the previous change, and the start is later than the payment             | Pass: Unit               |
| A22 | Tickets saved before the migration                                                                         | The migration is applied                                                                 | They are Unpaid, their other columns are unchanged, and their shops are `web`                      | Pass: Browser            |
| A23 | An unknown outcome                                                                                         | A reviewer inspects browser storage, the page address and backend logs                   | They hold no name, phone number or amount                                                          | Pass: Browser            |
| A24 | An unpaid ticket                                                                                           | Staff record payment using only the keyboard                                             | Focus is always visible, and is on the payment's result at the end                                 | Pass: Browser            |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md), [backend guide](../apps/backend/AGENTS.md) and [frontend guide](../apps/frontend/AGENTS.md). Use the `add-backend-feature`, `add-api-query` and `handling-failures` skills.
  - `bun run lint:fix`
  - `bunx turbo run lint format:check check-types test build --ui=stream`
  - `bun run --cwd apps/backend test:e2e` (needs PostgreSQL)
- Evidence for review, 25 December 2026. A1 to A24 **pass**, as marked in the table. All spec 001, 002 and 003 tests still pass.
  - Browser checks ran in Chrome on Linux (WSL2) against production builds of both apps, a temporary copy of the trial database and the reply-dropping proxy.
  - For A14 and A15, replies were dropped after the commit. Chrome then sent the same request again by itself. Both copies got `200`, and the database had one payment.
  - For A20, real double-clicks and a held Enter key were sent through Chrome's debugging protocol, on both buttons.
  - For A22, the 13 tickets, 39 services and 27 actions of the trial database were identical before and after the migration, and both shops became `web`.
  - 31 different defects were planted, one at a time. The tests missed 2 at first, and new tests now catch all 31.
  - An independent review found no way to record two payments and no access gap. It found six page defects, now fixed with tests: an outdated Unpaid after saving, a payment forgotten when staff moved on, late replies undoing Paid, a reload that doubted the saved ticket, and two contradictory messages.
  - Not checked: a screen reader, and browsers other than Chrome.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

- **Why the pending ID is stored here but not in spec 002.** After a reload, a service that shows the wrong progress is only confusing. An unpaid ticket could make staff ask the customer for the money twice.
- **Before real use.** This needs a real way to verify that a session is at the shop (a script marks it today), and corrections and holds under EXC-01.
- **A later spec that changes a shop's setup** must make payment read the setup again after locking the shop. Today it is read just before, which is safe because nothing changes it.
