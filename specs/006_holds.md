# Holds on one connected computer

Status: Built on 26 December 2026. Approved the same day under the standing agreement to recommended answers, with the recommended answer to every open question  
Owner: Shop owner for the proof and dispute rules, product and security for AUTH-02 (roles proposed in the [implementation plan](../docs/IMPLEMENTATION_PLAN.md))  
Context: Stage 1 of the [implementation plan](../docs/IMPLEMENTATION_PLAN.md), the hold part of checks R4 and R5. Requirements: [EXC-01, OUT-01, AUTH-02, WEB-02, SEC-01](../docs/PRD.md). Records: [data model §§4 and 5](../docs/DATA_MODEL.md). Builds on [005 Collection](005_collection.md), which can't yet refuse a handover for a lost ticket or a dispute. Next: [007 Corrections and cancellation](007_corrections_and_cancellation.md).

Missing prerequisite for real use: a real way to verify that a session is at the shop. Today only a trial script marks it.

Names of endpoints, fields and error codes below are **proposed**.

## Goal and scope

- User and job: Staff need to stop a handover when a customer has lost their ticket or disputes the order. The owner needs to review it before the laundry can leave.
- Observable outcome: A ticket on hold says so on its page, in the lists and in search, and can't be collected. It can be collected again only after the owner, at the shop, records what settled it.
- In scope:
  - Putting a ticket on hold for a lost ticket or a dispute, with a reason.
  - The owner's review at the shop, with proof for a lost ticket.
  - Refusing collection while any hold is open.
  - The owner at the shop can open tickets, the lists and search.
- Out of scope:
  - Conflicts between phones. They become a third kind of hold in stage 2.
  - Refunds and what was agreed in a paid dispute. The shop settles those outside Laundy.
  - Photos or copies of the proof. Laundy stores only what the owner wrote.
  - Holds in mobile and hybrid shops, where they go through the designated phone.

## Data model

| Field or state         | Type and allowed values                                                                               | Default, owner, and lifetime                                                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `Hold` (new)           | Shop scope, ticket, opening action ID, kind (`lost_ticket`, `dispute`), reason of 1 to 200 characters | Any number per ticket, but at most one open hold of each kind. Never deleted. Who opened it and when come from the action        |
| `Hold` resolution      | Resolving action ID, note of 1 to 200 characters, and for a lost ticket the kind of proof             | Empty while the hold is open. Set once, all together, and never changed                                                          |
| `HoldProof` (new)      | `ticket_copy`, `phone_check`                                                                          | Required for a lost ticket, empty for a dispute                                                                                  |
| `Ticket.openHoldCount` | Integer, 0 or more                                                                                    | 0. Changed in the same transaction as the hold, for the lists. The database refuses a collected ticket with a count other than 0 |
| `Action.kind`          | Adds `ticket.hold` and `ticket.resolve-hold`                                                          | As in spec 001                                                                                                                   |

Existing tickets have no holds and are otherwise unchanged.

### API

| Request                                            | Allowed session                                          | Result                                                                  |
| -------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------- |
| `POST /tickets/:ticketId/holds`                    | `shop` context, `counter` or `owner`, in a web-only shop | `200` with the ticket. Body: `{ actionId, membershipId, kind, reason }` |
| `POST /tickets/:ticketId/holds/:holdId/resolution` | `shop` context, `owner`, in a web-only shop              | `200` with the ticket. Body: `{ actionId, membershipId, note, proof? }` |
| `GET /tickets`, `/tickets/by-reference`, search    | Adds `owner` in `shop` context                           | As before                                                               |

- Every ticket response adds `holds`, newest first: `actionId`, kind, reason, who and when, and the `resolution` or `null`. The hold's ID is its opening action ID.
- Every ticket in a list or in search results adds `isOnHold`.
- New codes, all with status 409: `ON_HOLD` for a collection, `ALREADY_HELD` for a second open hold of the same kind, and `HOLD_RESOLVED` for a hold that was settled before. A collected ticket gives `ALREADY_COLLECTED`.
- A collection is checked in this order: `ALREADY_COLLECTED`, `ON_HOLD`, `NOT_READY`, `NOT_PAID`.
- `phone_check` for a ticket without a phone number, a lost ticket without a proof, and a dispute with one all give `400 BAD_REQUEST`.
- Locks, `membershipId`, action IDs, change times and the `404` for another shop's ticket work as in spec 005.

## Invariants

- A ticket with an open hold can't be collected, whoever asks and however the request is sent.
- A hold is resolved only by an owner in a session at the shop, never remotely.
- A lost ticket is never settled without one of the two kinds of proof. A name, or the owner's word alone, isn't enough.
- Resolving a hold records no payment and no collection, and gives nobody a right to do either.
- A hold, its reason and its resolution are never changed or deleted afterwards.
- A hold changes no service, price or payment.
- Unknown outcomes never tell staff that a handover is allowed.

## Edge cases and open decisions

| Starting condition or event                    | Expected behavior                                                                                                                                                                                                                                      | Decision owner if unresolved             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| What counts as proof for a lost ticket         | A photo or copy of the ticket that shows its reference, or an answered call or message to the phone number on the ticket. An identity card shows only a name, so it doesn't count.                                                                     | Settled at approval. Was open in PRD §11 |
| The customer has neither                       | The hold stays open, and the laundry stays in the shop. The page says so.                                                                                                                                                                              | Settled in EXC-01                        |
| How a dispute is cleared                       | The owner settles it with the customer outside Laundy, then writes down how.                                                                                                                                                                           | Settled at approval. Was open in PRD §11 |
| Who may put a ticket on hold                   | Counter staff and the owner, both at the shop. Processing staff ask them.                                                                                                                                                                              | Settled at approval                      |
| The owner also works at the counter            | They may open and settle the same hold. Collection is still a separate step with its own record.                                                                                                                                                       | Settled at approval                      |
| Services and payment while a ticket is on hold | Both stay possible. A payment must be recorded when the money is received. Only the handover stops.                                                                                                                                                    | Settled at approval                      |
| A lost ticket and a dispute at the same time   | Both holds are open. Each needs its own resolution.                                                                                                                                                                                                    | Settled in the data model                |
| The customer finds their ticket after all      | The owner settles the hold with the proof "copy of the ticket" and writes that the ticket itself was shown.                                                                                                                                            | Settled at approval                      |
| Collecting after a lost ticket was settled     | The customer can't show the ticket. Staff tick instead that the reference is on every bag and that this is the customer whose proof the owner accepted. The page shows what the owner wrote.                                                           | Settled at approval                      |
| A hold and a collection at the same moment     | Whichever reaches the server first counts. The other is refused, and its page shows the ticket as it is now.                                                                                                                                           | Settled in AUTH-02                       |
| A hold is needed after collection              | Refused. The laundry has left, so there is nothing to stop.                                                                                                                                                                                            | Settled at approval                      |
| The reply to a hold or a resolution is lost    | The page loads the ticket and looks for the action ID. Until that works, it says that the outcome is unknown and not to hand over the laundry, and it offers no collection. Trying again uses the same ID. After a reload, the ticket shows the truth. | As in spec 002                           |
| Reasons and notes can contain personal data    | The form asks to leave out customer details and identity numbers. They are never written to logs, and other shops can't read them.                                                                                                                     | Settled in SEC-01                        |
| A remote owner, or a mobile or hybrid shop     | The API refuses. The page shows the holds without a form.                                                                                                                                                                                              | Settled in AUTH-02 and EXC-01            |

## Acceptance tests

Trial data is that of [spec 001](001_ticket_intake.md): the ticket W-0001 for "Ibu Sari", with a total of Rp54,000.

Checks:

- **API:** `apps/backend/test/ticket-holds.e2e-spec.ts`
- **Page:** `apps/frontend/src/components/tickets/ticket-holds.spec.tsx`
- **Browser:** manual steps against production builds of both apps, recorded with browser and OS

| ID  | Given                                                                                       | When                                                                                                                                                    | Then                                                                                                                                           | Verification             |
| --- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| A1  | A ready, paid ticket                                                                        | Counter staff put it on hold as a lost ticket with a reason                                                                                             | The page shows "On hold", the reason, the staff member and the time, and offers no collection. A direct collection gets `409 ON_HOLD`          | Pass: API, Page, Browser |
| A2  | A held ticket                                                                               | A collection is sent for a ticket that is also unfinished and unpaid                                                                                    | API returns `409 ON_HOLD`, before `NOT_READY` and `NOT_PAID`                                                                                   | Pass: API                |
| A3  | The ticket from A1                                                                          | The owner at the shop settles it with a copy of the ticket and a note                                                                                   | The hold shows as settled with proof, note, owner and time. Collection is offered again. There is no collection and no new payment             | Pass: API, Page, Browser |
| A4  | An open lost-ticket hold                                                                    | The owner sends a resolution without proof, or without a note                                                                                           | Page and API refuse with `400`, and the hold stays open                                                                                        | Pass: API, Page          |
| A5  | A lost-ticket hold on a ticket without a phone number                                       | The owner opens the review, and also sends `phone_check` directly                                                                                       | The page doesn't offer the phone check. API returns `400`                                                                                      | Pass: API, Page          |
| A6  | An open dispute                                                                             | The owner settles it with a note                                                                                                                        | The hold is settled without a proof. A proof sent with it gets `400`                                                                           | Pass: API, Page          |
| A7  | A ticket with both kinds of hold open                                                       | The owner settles one of them                                                                                                                           | Collection still gets `409 ON_HOLD`. After the second one is settled, it succeeds                                                              | Pass: API                |
| A8  | An open hold                                                                                | A second hold of the same kind is sent, twice at the same moment                                                                                        | API returns `409 ALREADY_HELD`. There is one open hold                                                                                         | Pass: API                |
| A9  | A settled hold                                                                              | It is settled again, and a new hold of the same kind is opened                                                                                          | The first gets `409 HOLD_RESOLVED` and changes nothing. The second is accepted, and both show in the history                                   | Pass: API                |
| A10 | A ready, paid ticket                                                                        | A hold and a collection are sent at the same moment, 20 times over                                                                                      | Each time exactly one succeeds. The other gets `409 ON_HOLD` or `409 ALREADY_COLLECTED`. No collected ticket has an open hold                  | Pass: API                |
| A11 | A collected ticket                                                                          | Counter staff try to put it on hold                                                                                                                     | The page offers no hold. API returns `409 ALREADY_COLLECTED`                                                                                   | Pass: API, Page          |
| A12 | The same hold request, and the same resolution                                              | Each is sent twice at the same moment, then once with a different reason                                                                                | The repeats get `200` and there is one hold with one resolution. The changed content gets `409 ACTION_CONTENT_MISMATCH`                        | Pass: API                |
| A13 | Processing-only staff, a `remote` owner, a `remote` counter session and one without context | Each sends a hold and a resolution                                                                                                                      | Every response is `403 FORBIDDEN`. An expired session gets `401 UNAUTHORIZED`. Nothing changes                                                 | Pass: API                |
| A14 | Counter staff who aren't the owner                                                          | They send a resolution, and open the page                                                                                                               | API returns `403 FORBIDDEN`. The page says that the owner must settle it                                                                       | Pass: API, Page          |
| A15 | Shop A's ticket and hold                                                                    | Staff and the owner of shop B, and of another shop of the same provider, send a hold and a resolution. The owner also sends a hold ID of another ticket | All get `404 NOT_FOUND`, and nothing changes                                                                                                   | Pass: API                |
| A16 | Shops set to `mobile` and `hybrid`                                                          | Staff send a hold, and the owner a resolution                                                                                                           | API returns `403 FORBIDDEN`                                                                                                                    | Pass: API                |
| A17 | One person's open page                                                                      | Someone else signs in from another window, and a hold is sent from the first page                                                                       | API returns `409 SESSION_CHANGED`, and there is no hold                                                                                        | Pass: API                |
| A18 | A held ticket that was ready, and one that was late                                         | Staff open the lists and search for "sari"                                                                                                              | Both stay in their lists and in the results, marked "On hold"                                                                                  | Pass: API, Page          |
| A19 | A held ticket                                                                               | Staff finish a service and record the payment                                                                                                           | Both succeed, and the ticket stays on hold                                                                                                     | Pass: API                |
| A20 | An owner without another role, at the shop                                                  | They open the lists, a ticket and the search                                                                                                            | All work, without buttons for services, payment or collection. Sending those directly gets `403`. The same person `remote` gets `403` for all  | Pass: API, Page          |
| A21 | A lost ticket that was settled                                                              | Counter staff collect it                                                                                                                                | The box asks for the reference on every bag and for the customer whose proof was accepted, and shows the owner's note. The collection succeeds | Pass: Page, Browser      |
| A22 | The reply to a hold is lost, and then the ticket can't be loaded                            | Staff look at the page, then the connection returns                                                                                                     | It says "Outcome unknown", and not to hand over the laundry. It then shows the hold. There is one hold                                         | Pass: Page, Browser      |
| A23 | A hold request that never arrived                                                           | Staff send the same hold again                                                                                                                          | The page had said it wasn't saved. The second request has the same action ID                                                                   | Pass: Page               |
| A24 | An open page of a ready, paid ticket, while a colleague puts it on hold                     | Staff confirm the collection                                                                                                                            | The page says that the collection was not recorded and shows the hold                                                                          | Pass: Page               |
| A25 | A ready, paid ticket                                                                        | Staff put it on hold using only the keyboard                                                                                                            | Focus is always visible, and is on the hold at the end                                                                                         | Pass: Browser            |
| A26 | A database error after the hold row is written                                              | The transaction ends                                                                                                                                    | There is no hold, no action, and the count is unchanged                                                                                        | Pass: API                |
| A27 | The database                                                                                | A row says that a ticket with an open hold is collected, or that a lost ticket was settled without proof                                                | PostgreSQL refuses both                                                                                                                        | Pass: API                |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md), [backend guide](../apps/backend/AGENTS.md) and [frontend guide](../apps/frontend/AGENTS.md). Use the `add-backend-feature`, `add-api-query`, `add-form` and `handling-failures` skills.
  - `bun run lint:fix`
  - `bunx turbo run lint format:check check-types test build --ui=stream`
  - `bun run --cwd apps/backend test:e2e` (needs PostgreSQL)
- Evidence for review, 26 December 2026. A1 to A27 **pass**, as marked in the table. All tests of specs 001 to 005 still pass, except that A21 of spec 003 changed: the owner at the shop may now read tickets.
  - Browser checks ran in Chrome on Linux (WSL2) against production builds of both apps, with counter staff and the owner in two separate browsers, a temporary copy of the trial database and the reply-dropping proxy.
  - For A10, each of the 20 rounds had exactly one winner, and both orders occurred.
  - The migration was first tried on a copy of the trial database. Its 13 tickets were identical before and after.
  - 52 defects were planted, one at a time. The tests missed 3 at first, and new tests now catch all of them.
  - An independent review found no way to collect a held ticket and no access gap. It found six page defects, now fixed with tests. The most serious: a collection was still offered while it wasn't known whether a hold had been saved.
  - Not checked: a screen reader, and browsers other than Chrome.
  - The older test "never shows half of a change that is saved during a load" failed once while other test files ran. It waited for any session blocked on `line_change`, including those of other files. It now waits only for its own app's connection, passes beside unrelated readers, and still fails when the single snapshot is removed.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

- **What the app can't know.** It records that the owner accepted a proof, not that the proof was real.
- **Confirm with the shop owner.** The two kinds of proof and the dispute rule rest on the project owner's standing agreement to recommended answers. They are recorded in EXC-01.
