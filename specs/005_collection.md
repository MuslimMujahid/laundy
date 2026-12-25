# Collection on one connected computer

Status: Built on 25 December 2026. Approved the same day, with the recommended answer to every open question  
Owner: Shop owner for shop rules, product and security for AUTH-02 (roles proposed in the [implementation plan](../docs/IMPLEMENTATION_PLAN.md))  
Context: Stage 1 of the [implementation plan](../docs/IMPLEMENTATION_PLAN.md), the collection part of checks R3, R4, W1 and W2. Requirements: [OUT-01, AUTH-02, WEB-02, FLOW-01, LATE-01, SEC-01](../docs/PRD.md). Records: [data model §§4 and 5](../docs/DATA_MODEL.md). Builds on [002 Service progress](002_service_progress.md) and [003 Ticket lists and search](003_ticket_lists_and_search.md), and **needs [004 Record payment](004_record_payment.md) built first**.

Missing prerequisite for real use: holds for lost tickets and disputes under EXC-01 have no spec or code yet. OUT-01 forbids handing over a held ticket, so until then this feature is for trial use only.

Names of endpoints, fields and error codes below are **proposed**.

## Goal and scope

- User and job: Counter staff need to hand a finished, paid order back exactly once, and to know when they must not hand it over.
- Observable outcome: A ready, paid ticket can be confirmed as collected. It then shows Collected, with who confirmed it and when, and leaves the active lists. A second attempt shows that record instead of a new handover.
- In scope:
  - Confirming collection of a whole ticket.
  - The reason when collection isn't possible: unfinished services, or no payment.
  - The Collected status on the ticket page and in search results, and removal from the lists.
  - No more progress changes once a ticket is collected.
  - Recovery after a lost reply, including after a reload.
- Out of scope:
  - Partial collection. FLOW-01 excludes it.
  - Holds, lost tickets, disputes, corrections and cancellation under EXC-01.
  - Recording who picked up the laundry, signatures and photos. No requirement asks for them.
  - Numbers for individual bags, still open in PRD §11.
  - Collection on phones, assignments and their generation numbers.

## Data model

| Field or state                  | Type and allowed values                                              | Default, owner, and lifetime                                                                                                               |
| ------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `Collection` (new)              | Shop scope, ticket, action ID. Refers to the same ticket's `Payment` | At most one per ticket. Written once with its `Action`, then never changed or deleted. Staff member, session and time come from the action |
| `Ticket.collectedAt`            | UTC instant, set exactly when the ticket has a `Collection`          | Empty at intake. Written in the same transaction as the collection, for the lists                                                          |
| Ticket status (not stored)      | Adds `collected`, which comes before the statuses of spec 002        | Worked out by the API                                                                                                                      |
| `Action.kind`                   | Adds `ticket.collect`                                                | As in spec 001                                                                                                                             |
| Pending collection ID (browser) | `{ shopId, ticketId, reference, actionId }` in `sessionStorage`      | As the pending payment ID in spec 004                                                                                                      |

The migration adds one column and one table, and changes the index behind the lists to start with uncollected tickets. Existing tickets are not collected and are otherwise unchanged. As in spec 004, the assignment generation is left out.

### API

| Request                              | Allowed session                               | Result                                                                   |
| ------------------------------------ | --------------------------------------------- | ------------------------------------------------------------------------ |
| `POST /tickets/:ticketId/collection` | `shop` context, `counter`, in a web-only shop | `200` with the ticket and `isRepeat`. Body: `{ actionId, membershipId }` |

- Every ticket response adds `collection`: the staff name and time, or `null`.
- `isRepeat` is true when the action ID was already recorded. Only a page whose request comes back with `isRepeat: false` says to hand over the laundry. A copied tab sends the same action ID, so without this both tabs would say it.
- New codes, all with status 409, checked in this order: `ALREADY_COLLECTED`, `NOT_READY` and `NOT_PAID`.
- `POST /tickets/:ticketId/lines/:lineId/progress` also returns `409 ALREADY_COLLECTED`, unless the request repeats a change saved earlier.
- Shop setup, `membershipId`, action IDs, lookups and the `404` for another shop's ticket work as in spec 004.

### Confirming a collection

In one PostgreSQL transaction:

1. Check the person, role and session context, and lock the shop's row. Progress changes and payments take the same lock, so none can happen in between.
2. Look for the action ID. If the content matches, return the ticket as it is now. If not, return `ACTION_CONTENT_MISMATCH`.
3. Check that the shop is web-only and that the ticket isn't collected, has every service ready, and is paid.
4. Save the action, the collection and `collectedAt`.

The change time follows spec 002: always later than the ticket's previous change.

## Invariants

- A ticket has at most one collection, and never one without a payment. The database enforces both.
- When a collection is saved, every service on the ticket is ready.
- After collection, no service, payment or time on the ticket changes.
- Only counter staff in a session at the shop can confirm a collection. Being the owner alone isn't enough.
- The page tells staff to hand over the laundry only after the server has confirmed the collection, and only in the tab whose request was accepted.
- While an outcome is unknown, the page tells staff not to hand anything over.
- Nothing is recorded or queued while the browser is offline.

## Edge cases and open decisions

| Starting condition or event                                      | Expected behavior                                                                                                                                                                                                                                                                                                                       | Decision owner if unresolved                                                         |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Staff are about to confirm a collection                          | They compare the reference with the customer's ticket and with the label on every bag, then tick one box. Until then, they can't confirm.                                                                                                                                                                                               | Settled at approval                                                                  |
| The reply was lost, and the check finds the collection           | Show who confirmed it and when, and say: "If the laundry is still here, hand it over now. If the customer already has it, there is nothing left to do."                                                                                                                                                                                 | Settled at approval                                                                  |
| Staff confirm a collection by mistake                            | There is no undo, which could let the same laundry be handed over twice. The record stays, and the owner settles it outside Laundy.                                                                                                                                                                                                     | Settled at approval                                                                  |
| Customer has lost their ticket                                   | Staff must not hand over the laundry. EXC-01 requires independent proof and the owner's review. The app can't enforce this before holds exist.                                                                                                                                                                                          | Rule settled in EXC-01. Which proof is enough is open in PRD §11, for the shop owner |
| A service is unfinished, whether or not the ticket is paid       | Show which services are unfinished, and offer no collection.                                                                                                                                                                                                                                                                            | Settled in OUT-01                                                                    |
| Everything is ready, but the ticket is unpaid                    | Say to hand over the laundry only once the payment of the exact amount shows as Paid. Once it is recorded, collection becomes available on the same page. They stay two steps, each with its own record.                                                                                                                                | Order settled in OUT-01; two steps proposed here                                     |
| One person recorded the payment, another confirms the collection | Allow it. Each record names its own staff member.                                                                                                                                                                                                                                                                                       | Proposed here                                                                        |
| Two tabs confirm the same collection                             | One succeeds and says to hand over the laundry. The other gets `409 ALREADY_COLLECTED`, shows who confirmed it and when, and says not to hand anything over.                                                                                                                                                                            | Settled in AUTH-02                                                                   |
| A service is reopened while someone confirms the collection      | Whichever reaches the server first counts. The other is refused, and its page shows the ticket as it is now.                                                                                                                                                                                                                            | Proposed here                                                                        |
| Reply and lookup are both lost                                   | Say "Outcome unknown. Don't hand over the laundry yet", and offer only "Check again". The New ticket and Tickets pages point back to the ticket under "Check a collection". After a reload, a ticket that shows the collection settles it. If the ticket can't load either, the page says so and gives no advice to hand anything over. | Proposed in WEB-02                                                                   |
| Lookup finds nothing                                             | Say that the collection wasn't recorded and nothing may be handed over yet. Allow it again with the same action ID.                                                                                                                                                                                                                     | Proposed in WEB-02                                                                   |
| The page still shows an old state, such as unpaid                | The server decides. The page then shows the ticket as it is now.                                                                                                                                                                                                                                                                        | Settled in PRD §3                                                                    |
| Collected ticket in lists and search                             | It is in none of the three lists. Search still finds it, and shows Collected.                                                                                                                                                                                                                                                           | Settled in LATE-01 and spec 003                                                      |
| Processing-only staff, or a mobile or hybrid shop                | As in spec 004: show the state without a button.                                                                                                                                                                                                                                                                                        | As in spec 004                                                                       |

## Acceptance tests

Trial data is that of [spec 001](001_ticket_intake.md): the ticket W-0001 for "Ibu Sari", with a total of Rp54,000.

Checks:

- **API:** `apps/backend/test/ticket-collection.e2e-spec.ts`
- **Page:** `apps/frontend/src/components/tickets/ticket-collection.spec.tsx`
- **Browser:** manual steps against production builds of both apps, recorded with browser and OS. Lost replies use [drop-reply-proxy.mjs](../scripts/drop-reply-proxy.mjs)

| ID  | Given                                                                                                      | When                                                                                     | Then                                                                                                                                                                                 | Verification             |
| --- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ |
| A1  | A ready, paid ticket                                                                                       | Counter staff confirm the collection                                                     | The page says to hand over the laundry. The ticket shows Collected, the staff member and the time                                                                                    | Pass: API, Page, Browser |
| A2  | A paid ticket with the bed cover unfinished                                                                | Counter staff open it, and also send the request directly                                | The page names Bed Cover as unfinished and offers no collection. The API returns `409 NOT_READY`                                                                                     | Pass: API, Page          |
| A3  | An unpaid ticket with the bed cover unfinished                                                             | The request is sent directly                                                             | API returns `409 NOT_READY`                                                                                                                                                          | Pass: API                |
| A4  | A ready, unpaid ticket                                                                                     | Counter staff open it, and also send the request directly                                | The page says to hand over the laundry only once the payment of Rp54,000 shows as Paid. The API returns `409 NOT_PAID`                                                               | Pass: API, Page          |
| A5  | The page from A4                                                                                           | Staff record the payment, then confirm the collection                                    | Both succeed without a reload. The database has one payment and one collection                                                                                                       | Pass: Page, Browser      |
| A6  | A ready, paid ticket open in two tabs                                                                      | Both confirm at the same moment, with different action IDs                               | One gets `200`, the other `409 ALREADY_COLLECTED`. The database has one collection                                                                                                   | Pass: API                |
| A7  | The same two tabs                                                                                          | The second confirms after the first                                                      | Only the first says to hand over the laundry. The second shows who confirmed it and when, and says not to hand anything over                                                         | Pass: Page, Browser      |
| A8  | A ready, paid ticket                                                                                       | The same collection request is sent twice at the same moment                             | Both get `200` with the same collection. The database has one collection and one collection action                                                                                   | Pass: API                |
| A9  | A collected ticket                                                                                         | The API restarts, and a new collection request is sent                                   | API returns `409 ALREADY_COLLECTED`                                                                                                                                                  | Pass: Browser            |
| A10 | A ready, paid ticket                                                                                       | A collection and the reopening of a service are sent at the same moment, 20 times over   | Each time exactly one succeeds. The other gets `409 NOT_READY` or `409 ALREADY_COLLECTED`. No collected ticket has an unfinished service                                             | Pass: API                |
| A11 | A collected ticket                                                                                         | Processing staff open it, and also try to reopen a service directly                      | The page offers no change. The API returns `409 ALREADY_COLLECTED`, and nothing changes                                                                                              | Pass: API, Page          |
| A12 | A collected ticket whose last finish was saved earlier                                                     | That same finish request is sent again                                                   | API returns `200` with the collected ticket, and nothing changes                                                                                                                     | Pass: API                |
| A13 | A late ticket that was finished and paid                                                                   | Counter staff confirm the collection                                                     | It is in none of the three lists. A search for "sari" finds it as Collected and not overdue                                                                                          | Pass: API, Browser       |
| A14 | Processing-only staff, an at-shop owner with no other role, a `remote` owner and a session without context | Each sends a collection request for a ready, paid ticket                                 | Every response is `403 FORBIDDEN`. An expired session gets `401 UNAUTHORIZED`. The ticket isn't collected                                                                            | Pass: API                |
| A15 | Shop A's ready, paid ticket                                                                                | Counter staff of shop B, and of another shop of the same provider, send a collection     | Both get `404 NOT_FOUND`, and the ticket isn't collected                                                                                                                             | Pass: API                |
| A16 | A shop set to `mobile`, and one set to `hybrid`                                                            | Counter staff send a collection for a ready, paid ticket                                 | API returns `403 FORBIDDEN`                                                                                                                                                          | Pass: API                |
| A17 | One person's open page of a ready, paid ticket                                                             | Someone else signs in from another window, and collection is confirmed on the first page | API returns `409 SESSION_CHANGED`, the ticket isn't collected, and the page clears                                                                                                   | Pass: API, Page          |
| A18 | The collection commits, but its reply and the lookup are lost                                              | Staff wait, then reload the page once the ticket can load again                          | It says "Outcome unknown. Don't hand over the laundry yet" and offers only "Check again". After the reload it shows Collected with the two sentences of A25. There is one collection | Pass: Page, Browser      |
| A19 | The collection request never reaches the server                                                            | The lookup finds nothing, and staff confirm again                                        | Until then the page says that nothing may be handed over. The second request has the same action ID. There is one collection                                                         | Pass: Page               |
| A20 | An open page of a ready, paid ticket                                                                       | The browser goes offline, then online again                                              | While offline the button is disabled with the reason. Nothing is sent on reconnect                                                                                                   | Pass: Page, Browser      |
| A21 | A database error after the collection row is written                                                       | The transaction ends                                                                     | There is no collection, no action and no `collectedAt`                                                                                                                               | Pass: API                |
| A22 | A ready, paid ticket                                                                                       | Staff confirm the collection using only the keyboard                                     | Focus is always visible, and is on the result at the end                                                                                                                             | Pass: Browser            |
| A23 | A fresh ticket of Rp54,000 and combined-role staff                                                         | They find it, finish every service, record payment and confirm the collection            | Its history shows every step in order, with names and times. There is one payment and one collection                                                                                 | Pass: Browser            |
| A24 | A ready, paid ticket                                                                                       | Staff open the collection step without ticking the box                                   | The confirm button is disabled with the reason, and nothing is sent. Ticking the box enables it                                                                                      | Pass: Page               |
| A25 | A lost reply, and a collection that was recorded                                                           | The lookup finds it                                                                      | The page names who confirmed it and when, and shows the two sentences about whether the laundry is still here                                                                        | Pass: Page, Browser      |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md), [backend guide](../apps/backend/AGENTS.md) and [frontend guide](../apps/frontend/AGENTS.md). Use the `add-backend-feature`, `add-api-query` and `handling-failures` skills.
  - `bun run lint:fix`
  - `bunx turbo run lint format:check check-types test build --ui=stream`
  - `bun run --cwd apps/backend test:e2e` (needs PostgreSQL)
- Evidence for review, 25 December 2026. A1 to A25 **pass**, as marked in the table. All tests of specs 001 to 004 still pass.
  - Browser checks ran in Chrome on Linux (WSL2) against production builds of both apps, a temporary copy of the trial database and the reply-dropping proxy.
  - For A7, tab 1 refreshed itself when staff returned to it, so it no longer offered the collection. To test the refusal, the ticket was collected by a direct request while the page still offered it.
  - For A9, the API process was stopped and started, and a request with a new action ID got `409 ALREADY_COLLECTED`.
  - For A10, each of the 20 rounds had exactly one winner, and both orders occurred.
  - A tab duplicated while the outcome was unknown showed the recorded collection, not "Hand over the laundry now".
  - The 13 tickets and 39 services of the trial database, with their actions and changes, were identical before and after the migration.
  - 34 different defects were planted, one at a time. The tests catch all of them.
  - An independent review found no way to collect twice or without payment, and no access gap. It found page defects, now fixed with tests: a duplicated tab that could also say to hand over the laundry, focus lost on Cancel, contradictory advice about money while a payment was unknown, and an old refusal that stayed.
  - Not checked: a screen reader, and browsers other than Chrome.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

- **What the app can't know.** It records that staff confirmed a handover, not that the laundry left the shop. That is why an unknown outcome always means keeping the laundry at the counter.
- **Holds come next.** The spec for EXC-01 must add "no unresolved hold" to the checks in step 3, and test it, before real customers use this.
