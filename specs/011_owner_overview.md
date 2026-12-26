# Owner overview from elsewhere

Status: Approved on 26 December 2026 under the standing agreement to recommended answers, with the recommended answer to every open question  
Owner: Shop owner and product (roles proposed in the [implementation plan](../docs/IMPLEMENTATION_PLAN.md))  
Context: Stage 1 of the [implementation plan](../docs/IMPLEMENTATION_PLAN.md), check W3, the remote lists of W1, and the software part of G4. Requirements: [OWNER-01, LATE-01, SEC-01](../docs/PRD.md). Read paths: [data model §6](../docs/DATA_MODEL.md). Builds on [003 Ticket lists and search](003_ticket_lists_and_search.md) and [010 Shop computers and two-step sign-in](010_real_sessions.md), which decides who is an owner elsewhere.

Names of endpoints, fields and page texts below are **proposed**.

## Goal and scope

- User and job: The owner is not at the shop and wants to know which orders are late, without calling the staff.
- Observable outcome: After signing in elsewhere, the owner sees which orders are late, which are not due yet and which wait for pickup. The page says when the server last confirmed that, and never presents old information as current.
- In scope:
  - The home page of an owner elsewhere, with three lists from one moment.
  - Marking what an old snapshot can't tell.
- Out of scope:
  - Active phones, their contact times and the 120-second warning (OWNER-01, plan A6). There are no phones yet. That comes with the phone app.
  - Opening, searching or changing a ticket from elsewhere. That stays at the shop.
  - Payment status, turnover, reports and notifications.

## Data model

Nothing new is stored.

| Field or state          | Type and allowed values                                                                           | Default, owner, and lifetime                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Snapshot (not stored)   | `takenAt` and three lists, all read from the database at the same moment                          | Made by the API for each request. The page keeps the last one until the next arrives or the page goes |
| Late                    | Unfinished, not cancelled, and promised before `takenAt`                                          | Worked out by the API, as in spec 003                                                                 |
| Not due yet             | Unfinished, not cancelled, and promised at `takenAt` or later                                     | Worked out by the API                                                                                 |
| Awaiting collection     | Ready, and neither collected nor cancelled                                                        | Worked out by the API                                                                                 |
| Unverified (page only)  | A ticket that was not due yet at `takenAt`, and whose promise has passed since                    | Worked out by the page every few seconds                                                              |
| Out of date (page only) | A refresh failed or the browser went offline since the snapshot, or the snapshot is 2 minutes old | Worked out by the page. Ends with the next snapshot                                                   |

### API

| Request                        | Allowed session                    | Result                                                                                           |
| ------------------------------ | ---------------------------------- | ------------------------------------------------------------------------------------------------ |
| `GET /overview?membershipId=…` | An owner, at the shop or elsewhere | `200` with `{ takenAt, overdue, notDue, awaitingCollection }`. Each list is `{ total, tickets }` |

- Each ticket has `reference`, `promisedAt`, `timeZone`, `readyAt`, `status`, `isOnHold` and `unfinishedServices`. It has no customer name, no phone number, no amount and no ID.
- A list holds at most 200 tickets, earliest promise first, or earliest ready time first for awaiting collection. `total` counts all of them.
- `membershipId` is the person the page was opened by, as in spec 003. Someone else gets `409 SESSION_CHANGED`.

## Invariants

- The three lists never overlap, and together they hold every ticket that is neither collected nor cancelled.
- No customer name or phone number reaches a browser outside the shop.
- A ticket is only called late if the server said so. The page never decides that from its own clock.
- Nothing on this page changes a ticket, and every ticket endpoint stays closed to an owner elsewhere.
- Looking at the page doesn't keep a session alive.

## Edge cases and open decisions

| Starting condition or event                                                                | Expected behavior                                                                                                                                                                       | Decision owner if unresolved                     |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Is a customer's name a contact detail?                                                     | It is left out, like the phone number. The reference is enough to ask the staff about an order                                                                                          | Settled at approval. Confirm with the shop owner |
| Nothing has been loaded yet                                                                | "No data yet", with what went wrong and "Try again". It doesn't say that nothing is late                                                                                                | Settled in OWNER-01                              |
| Nothing is late                                                                            | "No overdue tickets" with the time of the check                                                                                                                                         | Settled in OWNER-01                              |
| A refresh fails                                                                            | The page is marked out of date at once, before any retry, with the time of the last snapshot. The lists stay                                                                            | Settled in OWNER-01                              |
| A promise passes after the last snapshot                                                   | The ticket moves to "Not verified". The page says that it may have been finished in time                                                                                                | Settled in OWNER-01                              |
| The phone or computer slept, and the page is opened again                                  | The old snapshot is marked out of date until a new one arrives                                                                                                                          | Settled in OWNER-01                              |
| The device's clock is wrong or changed                                                     | The page only uses the time that passed since the request. If the clock was set back since, the age is unknown: the page is out of date and nothing that was not due counts as verified | Settled at approval                              |
| The counter's browser is disconnected or nobody is at the shop                             | The page still shows what the server knows. It doesn't claim that someone is there                                                                                                      | Settled in OWNER-01                              |
| A web-only shop                                                                            | No warning about phones                                                                                                                                                                 | Settled in OWNER-01, plan W3                     |
| A shop that also or only works with phones                                                 | A fixed notice says that work on phones may be missing, until the phone app reports its contact times                                                                                   | Settled at approval                              |
| A ticket is on hold                                                                        | It stays in its list, marked "On hold"                                                                                                                                                  | Settled at approval                              |
| More than 200 tickets in a list                                                            | The first 200, and how many there are in all. A shop with 200 late orders has another problem than this page                                                                            | Settled at approval                              |
| Only 200 of the tickets that aren't due were sent, and the time of all of those has passed | None of them counts as not due any more. The page can't know when the others are due                                                                                                    | Settled in OWNER-01                              |
| The owner loses the role or the session ends                                               | The page shows nothing from the shop within a minute, as in spec 010                                                                                                                    | Settled in SEC-01                                |

## Acceptance tests

Checks:

- **API:** `apps/backend/test/overview.e2e-spec.ts`
- **Page:** `apps/frontend/src/components/overview/overview.spec.tsx`
- **Browser:** manual steps against production builds of both apps, recorded with browser and OS

| ID  | Given                                                                                    | When                                                             | Then                                                                                                                          | Verification       |
| --- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| A1  | One ticket each: late, promised later, ready, collected, cancelled, and late but on hold | An owner elsewhere opens the overview                            | Late: two, one marked on hold. Not due: one. Awaiting collection: one. The collected and cancelled ones are in no list        | API, Page, Browser |
| A2  | An unfinished ticket promised for 14:00                                                  | A snapshot is taken at 14:00, at 14:01, and after it is finished | Not due, then late once although two services are unfinished, then awaiting collection                                        | API                |
| A3  | Tickets with names and phone numbers                                                     | The whole answer is searched                                     | It holds no name, phone number, amount or ID                                                                                  | API                |
| A4  | A counter employee, a processing employee, an owner of another shop, no session          | They ask for the overview                                        | `403`, `403`, only their own shop's tickets, `401`                                                                            | API                |
| A5  | Someone else has signed in since                                                         | The page refreshes                                               | `409 SESSION_CHANGED`, and the page shows nothing any more                                                                    | API, Page          |
| A6  | A shop where orders are taken in, finished, paid, collected, corrected and cancelled     | After each of five steps, one of them with nothing late          | The late references are exactly those of the staff's own overdue list, and all three lists together equal the staff's lists   | API                |
| A7  | A ticket is finished while a snapshot is read, many times over                           | The snapshots are compared                                       | The ticket is in exactly one list each time                                                                                   | API                |
| A8  | A web-only shop, and a shop with phones                                                  | The page opens                                                   | No word about phones, and the notice about them                                                                               | Page               |
| A9  | A snapshot from 13:50 with an unfinished order due at 14:00                              | No refresh succeeds until 14:15                                  | Marked out of date since the first failure, "Last confirmed 13:50". The order is under "Not verified" and not under "Overdue" | Page, Browser      |
| A10 | The first load fails, then works with nothing late                                       | The page opens, and "Try again" is pressed                       | "No data yet", then "No overdue tickets"                                                                                      | Page               |
| A11 | A page that was open while the device slept for an hour                                  | It is looked at again before the new answer arrives              | Out of date, until the answer arrives                                                                                         | Page               |
| A12 | The device's clock is an hour ahead, or is set back by an hour while the page is open    | The page shows a new snapshot, and an old one                    | Nothing is unverified for the wrong clock alone. After setting it back, the page is out of date                               | Page               |
| A13 | 201 late tickets                                                                         | The overview opens                                               | 200 are shown, and "Showing 200 of 201"                                                                                       | API, Page          |
| A14 | The overview is open                                                                     | Refreshes and "Refresh now" with only the keyboard               | Focus is visible and never lost                                                                                               | Page, Browser      |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md), [backend guide](../apps/backend/AGENTS.md) and [frontend guide](../apps/frontend/AGENTS.md). Use the `add-backend-feature` and `add-api-query` skills.
  - `bun run lint:fix`
  - `bunx turbo run lint format:check check-types test build --ui=stream`
  - `bun run --cwd apps/backend test:e2e` (needs PostgreSQL)
- Evidence for review, 26 December 2026:
  - **A1 to A14:** pass, in the checks named in the table. The full end-to-end suite passes too.
  - **Browser (A1, A9, A14):** pass in Chromium on Linux, with production builds of both apps and a copy of the trial data. For A9 the API was really stopped, for one minute instead of 25. The longer times are covered by the page tests.
  - **15 planted defects:** all noticed by the tests.
  - **Independent review:** nothing found in the API. Ten findings on the page, all fixed. The two that mattered: the out-of-date mark went away on reconnecting, before the server had answered, and tickets beyond the first 200 still counted as not due when nobody could know that.
  - **Not run:** other browsers, a real phone, and a screen reader.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

- **Why one request for three lists.** Three requests would show three moments. A ticket finished in between could then be in two lists, or in none.
- **Why the owner's page doesn't work out lateness itself.** It can't know whether the staff finished an order after the last snapshot.
- **G4 needs people.** It compares the owner's answers with the shop's records at the same time, five times. A6 does that with synthetic data. The real comparison waits for a pilot.
