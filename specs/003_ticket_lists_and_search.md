# Ticket lists and search on one connected computer

Status: Approved on 25 December 2026, with the recommended answer to every open question. Built and tested the same day, for trial use with synthetic data only  
Owner: Shop owner and product (roles proposed in the [implementation plan](../docs/IMPLEMENTATION_PLAN.md))  
Context: Stage 1 of the [implementation plan](../docs/IMPLEMENTATION_PLAN.md), the lookup part of check R1 and the list part of R3. Requirements: [IN-01, LATE-01, WEB-02, SEC-01](../docs/PRD.md). Read paths: [data model §6](../docs/DATA_MODEL.md). Builds on [001 Ticket intake](001_ticket_intake.md) and on [002 Service progress](002_service_progress.md), because lateness depends on which services are finished.

Today a ticket can only be found by its exact reference. If a tab closes during an uncertain save, staff may not know that reference. Search closes this gap, which spec 001 accepted for the trial only.

Names of endpoints, fields and page addresses below were proposed here and are now built.

## Goal and scope

- User and job: Staff at the shop need to see what to work on next, what is late and what is waiting for pickup, and to find a customer's ticket without its reference.
- Observable outcome: A Tickets page shows unfinished, overdue and awaiting-collection tickets. Typing part of a name or phone number finds the ticket.
- In scope:
  - One Tickets page at `/tickets` with three lists and a search field, linked from every shop page.
  - Search by name, phone number or exact reference.
  - A label on results that may be out of date.
- Out of scope:
  - The remote owner's overdue view, which must leave out contact details and has its own freshness rules in OWNER-01.
  - Collected and cancelled tickets. The specs that add those states must take them off these lists.
  - Payment status on the lists, notifications, printing and reports.
  - Changing progress from a list. Staff open the ticket to do that.

## Data model

| Field or state               | Type and allowed values                                                                                   | Default, owner, and lifetime                                                              |
| ---------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `Ticket.customerPhoneDigits` | The phone number's digits only, with a leading `62` stored as `0`. Empty if there is no phone or no digit | Written by the API at intake. The migration fills it in for existing tickets. Never shown |
| Unfinished (not stored)      | Tickets without a `readyAt`                                                                               | Worked out by the API for each request                                                    |
| Overdue (not stored)         | Unfinished tickets whose `promisedAt` is earlier than the server's current time                           | Worked out by the API for each request, never from the browser's clock                    |
| Awaiting collection          | Tickets with a `readyAt`                                                                                  | Worked out by the API for each request                                                    |
| Search text                  | 2 to 100 characters after trimming                                                                        | Page memory only. Cleared on reload, on sign-out and when staff leave the page            |

A new migration adds the column and one index that serves all three lists. `customerPhone` stays exactly as staff typed it.

### API

| Request                                               | Allowed session                           | Result                                                                                                               |
| ----------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `GET /tickets?list=…&membershipId=…&offset=…&limit=…` | `shop` context, `counter` or `processing` | One page of `unfinished`, `overdue` or `awaiting-collection` tickets, with the total. `limit` is 1 to 50, default 50 |
| `POST /tickets/search`                                | `shop` context, `counter` or `processing` | Up to 50 matching tickets with the total number of matches. Body: `{ membershipId, query }`. It changes nothing      |

- `membershipId` is the person the page was opened by. If someone else is signed in by then, the API returns `409 SESSION_CHANGED` and no tickets, as spec 002 does for changes.
- Each result has the reference, customer name, intake time, promise, status, ready time, labels of unfinished services, and whether it is overdue. Search results add the phone number, to tell namesakes apart.
- Search uses `POST` so that names and phone numbers don't end up in server logs or browser history. For the same reason, the page address never contains the search text.
- Unfinished and overdue tickets are sorted by earliest promise. Awaiting-collection tickets are sorted by earliest ready time. Search results show the newest intake first. Equal times are ordered by ticket ID, so that pages stay stable.

### What a search matches

- **Reference:** the whole reference, ignoring letter case and surrounding spaces.
- **Name:** any part of the name, ignoring letter case. `%` and `_` are ordinary characters.
- **Phone:** any part of the number, when the text has at least 4 digits and otherwise only spaces, `+`, `-`, `.` or brackets. A leading `62` or `+62` counts as `0` at the start of a number, and a `62` from inside a number is found as well.

## Invariants

- A ticket is in exactly one of Unfinished and Awaiting collection. Overdue tickets are always in Unfinished too.
- A ticket appears once in a list or search, however many services are late or matching.
- A ticket is overdue only after its promise has passed, not at that moment. Payment never affects this.
- Lists and search only ever return the signed-in member's shop.
- Search text, names and phone numbers never appear in browser storage, page addresses or logs.
- An empty list and a list that couldn't be loaded never look the same.
- Listing and searching change no record.

## Edge cases and open decisions

| Starting condition or event                                                  | Expected behavior                                                                                                                                                         | Decision owner if unresolved                                         |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| No ticket is overdue                                                         | Say "No overdue tickets" with the time it was checked.                                                                                                                    | Proposed, from OWNER-01                                              |
| The page stays open while a promise passes                                   | The open list refreshes every minute and when the tab regains focus. The ticket then shows as overdue.                                                                    | Proposed here                                                        |
| Someone else signs in from another window, and this page refreshes by itself | Load nothing, so another shop's customers never appear here. Clear the page.                                                                                              | Added after review                                                   |
| Browser is disconnected, or a refresh fails                                  | Keep the last list, and say that it may be out of date and when it was last confirmed. If nothing was loaded, say that the list couldn't be loaded and offer "Try again". | Proposed in WEB-02                                                   |
| Two customers have the same name                                             | Show both tickets, with reference, intake time, promise and phone number.                                                                                                 | Settled in IN-01                                                     |
| Same number typed as `0812…`, `+62 812…` or `62-812…`                        | Treat them as the same Indonesian number. Searching any part of the number works, whichever way it was typed.                                                             | Settled at approval                                                  |
| Which tickets does search cover?                                             | Every ticket in the shop, with its status shown. Collected and cancelled tickets stay searchable once those states exist.                                                 | Settled at approval. Needs a test in the specs that add those states |
| Search text has fewer than 2 characters                                      | Ask for at least 2 characters and send no request. The API returns `400`.                                                                                                 | Proposed here                                                        |
| Search finds nothing                                                         | Say that no ticket matches, and suggest checking the spelling or the bag label.                                                                                           | Proposed here                                                        |
| More than 50 tickets match                                                   | Show the newest 50 with the total, and ask staff to type more.                                                                                                            | Proposed here                                                        |
| A list has more than 50 tickets                                              | Show the first 50 with the total and a "Show more" button.                                                                                                                | Proposed here                                                        |
| Tickets come and go between two pages of a list                              | "Show more" also reloads the earlier pages, so that none is missing or repeated. The time shown is that of the oldest page.                                               | Added after review                                                   |
| An older search answers after a newer one                                    | Ignore the older answer.                                                                                                                                                  | Proposed here                                                        |
| A service is reopened after its promise                                      | The ticket moves from Awaiting collection to Unfinished and Overdue.                                                                                                      | Follows from LATE-01 and spec 002                                    |
| Processing-only staff sign in                                                | The start page still says that only counter staff take in orders, and links to Tickets.                                                                                   | Proposed here                                                        |
| Remote owner opens the Tickets page                                          | API returns `403`. The page says that tickets can only be viewed at the shop.                                                                                             | Proposed in spec 001; the later view is confirmed in OWNER-01        |
| Staff sign out, or someone else signs in from another tab                    | Clear the lists, results and search text, as spec 001 does for tickets.                                                                                                   | Proposed in SEC-01 and spec 001                                      |

## Acceptance tests

Trial data is that of [spec 001](001_ticket_intake.md), with the shop's time zone `Asia/Jakarta`. API tests insert tickets with set intake, promise and ready times, and pass the current time to the query for A2 and A3.

Checks:

- **API:** `apps/backend/test/ticket-lists.e2e-spec.ts`
- **Page:** `apps/frontend/src/components/tickets/ticket-list.spec.tsx`
- **Browser:** manual steps against production builds of both apps, recorded with browser and OS

| ID  | Given                                                                                                                    | When                                                                         | Then                                                                                                                            | Verification             |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| A1  | Three unfinished tickets promised at 16:00, 14:00 and 15:00                                                              | Staff open Unfinished                                                        | They appear in the order 14:00, 15:00, 16:00, each with its unfinished services                                                 | Pass: API, Browser       |
| A2  | One ticket promised at 14:00 with two unfinished services                                                                | Overdue is requested as of exactly 14:00                                     | It is empty, with a total of 0                                                                                                  | Pass: API                |
| A3  | The ticket from A2                                                                                                       | Overdue is requested as of 14:01                                             | It has the ticket once, with a total of 1. Unfinished still has it too, marked overdue                                          | Pass: API                |
| A4  | An overdue ticket with one unfinished service                                                                            | Staff finish that service                                                    | The ticket leaves Unfinished and Overdue, and appears in Awaiting collection with its ready time                                | Pass: API, Browser       |
| A5  | A ticket awaiting collection whose promise has passed                                                                    | Staff reopen one service with a reason                                       | It leaves Awaiting collection, and appears in Unfinished and Overdue                                                            | Pass: API                |
| A6  | Two tickets made ready at 12:00 and 11:00                                                                                | Staff open Awaiting collection                                               | The one from 11:00 comes first                                                                                                  | Pass: API                |
| A7  | A shop with no late tickets                                                                                              | Staff open Overdue                                                           | The page says "No overdue tickets" and when that was checked                                                                    | Pass: Page, Browser      |
| A8  | The list request fails and nothing was loaded before                                                                     | Staff open Overdue                                                           | The page says the list couldn't be loaded and offers "Try again". It doesn't say "No overdue tickets"                           | Pass: Page               |
| A9  | A loaded list                                                                                                            | The browser goes offline                                                     | The list stays, marked as possibly out of date with its last confirmed time                                                     | Pass: Page, Browser      |
| A10 | An open Unfinished list, with a ticket whose promise is about to pass                                                    | One minute passes after the promise                                          | The ticket is marked overdue without a reload                                                                                   | Pass: Page               |
| A11 | 51 unfinished tickets                                                                                                    | Staff open Unfinished, then press "Show more"                                | The page first shows 50 of 51, then all 51, with no ticket repeated                                                             | Pass: API, Page          |
| A12 | A ticket for "Ibu Sari"                                                                                                  | Staff search "sari"                                                          | The ticket appears, and opens when chosen                                                                                       | Pass: API, Browser       |
| A13 | Two tickets for "Ibu Sari" with different phone numbers                                                                  | Staff search "Ibu Sari"                                                      | Both appear, each with its own reference, intake time, promise and phone number                                                 | Pass: API, Page          |
| A14 | A ticket with the reference `W-0001`                                                                                     | Staff search " w-0001 "                                                      | That ticket appears                                                                                                             | Pass: API                |
| A15 | A ticket with the phone number `0812-3456-7890`                                                                          | Staff search "3456 78"                                                       | That ticket appears                                                                                                             | Pass: API                |
| A16 | Tickets for "Ibu Sari" and "Diskon 50%"                                                                                  | Staff search "0%"                                                            | Only "Diskon 50%" appears                                                                                                       | Pass: API                |
| A17 | The search field                                                                                                         | Staff search for one letter                                                  | The page asks for at least 2 characters and sends no request. The same query sent straight to the API returns `400 BAD_REQUEST` | Pass: API, Page          |
| A18 | 51 tickets for customers named "Sari"                                                                                    | Staff search "sari"                                                          | The newest 50 appear, with a total of 51 and a request to type more                                                             | Pass: API, Page          |
| A19 | A search for "sa" that is still loading                                                                                  | Staff search "budi", and the reply for "sa" arrives last                     | Only the results for "budi" are shown                                                                                           | Pass: Page               |
| A20 | Shop A has overdue and ready tickets for "Ibu Sari"                                                                      | Counter staff of shop B request every list and search "Sari"                 | Every result is empty with a total of 0                                                                                         | Pass: API                |
| A21 | A `remote` owner session, and a session without context. Since [spec 006](006_holds.md), an owner at the shop is allowed | Each requests a list and a search                                            | Every response is `403 FORBIDDEN`. An expired session gets `401 UNAUTHORIZED`                                                   | Pass: API                |
| A22 | Tickets saved with `0812-3456-7890` and `+62 812 3456 7890`                                                              | Staff search "+62 812 3456"                                                  | Both appear.                                                                                                                    | Pass: API                |
| A23 | A ticket with a phone number, saved before the migration                                                                 | The migration is applied and staff search part of the number                 | The ticket appears, and its phone number is shown as originally typed                                                           | Pass: Browser            |
| A24 | Search results for "Ibu Sari"                                                                                            | A reviewer inspects the address, browser storage and backend logs            | None of them contains "Sari" or a phone number                                                                                  | Pass: Browser            |
| A25 | Search results on screen                                                                                                 | Staff sign out and press Back                                                | The sign-in page appears with no name, reference or phone number                                                                | Pass: Browser            |
| A26 | Processing-only staff                                                                                                    | They sign in and follow the link to Tickets                                  | The Unfinished list opens                                                                                                       | Pass: Page, Browser      |
| A27 | The Tickets page                                                                                                         | Staff switch lists, search and open a result using only the keyboard         | Focus is always visible, and the ticket opens                                                                                   | Pass: Browser            |
| A28 | One person's open list                                                                                                   | Someone else signs in from another window, and the list refreshes by itself  | API returns `409 SESSION_CHANGED` with no tickets, and the page clears                                                          | Pass: API, Page, Browser |
| A29 | 50 of 52 tickets shown                                                                                                   | One ticket leaves the list while another joins, then staff press "Show more" | All 52 current tickets are shown, once each                                                                                     | Pass: Page               |
| A30 | A first page loaded at 14:00                                                                                             | Staff press "Show more" at 14:10, and only the new page can be loaded        | The list is marked as possibly out of date, last confirmed at 14:00                                                             | Pass: Page               |
| A31 | Keyboard focus on a ticket, on "Show more" or on "Try again"                                                             | A refresh removes it                                                         | Focus moves to the list, not to the top of the page. "Try again" stays in place while it retries                                | Pass: Page               |
| A32 | Two shops of the same provider                                                                                           | Staff of one request every list and search for the other's tickets           | Every result is empty with a total of 0                                                                                         | Pass: API                |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md), [backend guide](../apps/backend/AGENTS.md) and [frontend guide](../apps/frontend/AGENTS.md). Use the `add-backend-feature`, `add-api-query` and `add-form` skills.
  - `bun run lint:fix`
  - `bunx turbo run lint format:check check-types test build --ui=stream`
  - `bun run --cwd apps/backend test:e2e` (needs PostgreSQL)
- Evidence for review: A1 to A32 pass on 25 December 2026, and all spec 001 and 002 tests still pass.
  - Browser checks ran in headless Chrome 151 on Linux (WSL2), with production builds of both apps and a temporary copy of the trial database.
  - For A23, tickets were given phone numbers in two formats before the migration ran on that copy. The other columns stayed the same.
  - An independent review before release found the problems behind A28 to A32.
  - Planted defects were used to check that the tests fail when they should. One can't be caught: without the order by ticket ID for equal times, PostgreSQL happens to return the same order, because its indexes contain the ID.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

- **Finding a ticket after an uncertain save.** This lets staff find it by name after the tab has closed. It doesn't stop them from entering the order twice without looking.
- **Speed.** Searching any part of a name reads all of a shop's tickets. With 60,000 made-up tickets in one shop, a search took about 40 ms in the database and each list under 1 ms. That is fine for a trial. Measure it with the shop's real volume before adding a special index, as data model §6 asks.
- **The reference box in the page header stays.** It opens a ticket directly from the label on a bag. It now accepts only text shaped like a reference, so that a name or phone number typed there doesn't end up in the page address.
- **Phone numbers it can miss.** A number typed without its leading `0` (`812-3456…`) isn't found by `0812…`, but any later part of it works. A local number that itself starts with `62` is stored with `0` instead.
- **Applying the migration.** Stop the API first. A ticket saved by the old version after the migration would have no searchable phone number.
