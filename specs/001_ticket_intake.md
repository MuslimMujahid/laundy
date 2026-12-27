# Ticket intake on one connected computer

Status: Approved on 25 December 2026, with the recommended answer to every open question. Built and tested the same day, for trial use with synthetic data only  
Owner: Shop owner and product for shop rules, product and security for session rules (roles proposed in the [implementation plan](../docs/IMPLEMENTATION_PLAN.md))  
Context: Stage 0A of the [implementation plan](../docs/IMPLEMENTATION_PLAN.md). Requirements: [WEB-01, WEB-02, IN-01, RATE-01, SEC-01](../docs/PRD.md). Records: [data model §§1, 3, 4 and 5](../docs/DATA_MODEL.md). Browser recovery: [architecture §4](../ARCHITECTURE.md).

Before this feature, the code had only email sign-in and `GET /users/me` ([auth.ts](../apps/backend/src/infra/auth/auth.ts)). This spec added shop, role, rate, ticket and action records, a sign-in page, and trial data.

**Changed on 27 December 2026 by [spec 020](020_pay_now_or_on_collection.md):** a new ticket also needs the answer to "When do they pay?", and saving it prints two papers.

## Goal and scope

- User and job: Counter staff at the shop need to save a mixed order once, even when the connection drops while saving.
- Observable outcome: A counter employee signs in, saves the Rp54,000 example and gets a reference. If the reply is lost, they reload and see that same ticket. No second ticket exists.
- In scope:
  - Shop membership, roles and session context, checked by the API on every ticket, rate and action request.
  - A sign-in page, sign-out, an intake form, and ticket lookup by reference.
  - Prices and totals calculated by the server and stored on the ticket.
  - Action IDs, lookup of an earlier save, and safe retry.
  - A trial data script with two providers, each with one shop, and a script that marks a test session as `shop` or `remote`.
- Out of scope:
  - Rate and staff management screens, service progress, promise changes, corrections and cancellation.
  - Payment, collection, holds and AUTH-02 authority.
  - The owner dashboard, including remote ticket viewing, and the second sign-in factor for remote owners.
  - Search by customer name or phone number. IN-01 still needs it in stage 1.
  - Phones, action sequences, the shop feed and sync records.
  - Real customer data and live use.

## Data model

Every shop record carries `providerId` and `shopId`. Foreign keys between shop records include both, so a line can't point to another shop's rate.

| Field or state              | Type and allowed values                                                                                                                                                | Default, owner, and lifetime                                                                                                                                       |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Provider`, `Shop`          | UUIDs, name. Shop has an IANA time zone and `nextTicketNumber`, an integer from 1                                                                                      | Created by the trial script. The counter only increases, in the same transaction as a ticket                                                                       |
| `Membership`                | UUID, `userId`, `active`. Unique per user and shop                                                                                                                     | Created by the trial script. Inactive or absent means no access. Deleting a user never deletes it                                                                  |
| `MembershipRole`            | `counter`, `processing` or `owner`. Unique per membership and role                                                                                                     | Created by the trial script. `owner` alone gives no counter rights                                                                                                 |
| `SessionContext`            | Better Auth session ID (unique), membership, `shop` or `remote`                                                                                                        | No default. Written only by the trial script or test setup. Removed with its session                                                                               |
| `Service`                   | UUID, label, unit `kg` or `piece`                                                                                                                                      | Created by the trial script                                                                                                                                        |
| `RateList`, `Rate`          | List version is an integer from 1, unique per shop. Rate is a positive whole-rupiah amount, unique per list and service                                                | Created by the trial script and never changed. The highest version is current                                                                                      |
| `Ticket`                    | UUID, `reference`, `customerName`, optional `customerPhone`, `intakeAt`, `promisedAt`, `timeZone`, `totalIdr`, `actionId`                                              | Written once by intake. Reference is unique per shop. Instants are stored in UTC, and `timeZone` is copied from the shop                                           |
| `TicketLine`                | UUID, ticket, service, rate, position, quoted label, unit, integer `quantity`, `unitPriceIdr`, `amountIdr`                                                             | Written with the ticket. `quantity` is hundredths of a kilogram or whole pieces                                                                                    |
| `Action`                    | `actionId` (UUID from the browser, unique per shop), kind `ticket.create`, fingerprint of the submitted content, membership, session ID, server time, resulting ticket | Written with the ticket and never changed. Session ID is plain text without a foreign key, because Better Auth deletes the session row at sign-out                 |
| Pending action ID (browser) | `{ shopId, actionId }` in `sessionStorage`                                                                                                                             | Written before the first submission. Kept through reload, sign-out and expiry. Removed once staff have seen the saved ticket. Never holds customer or line details |

The migration only adds tables. Existing accounts stay as they are and have no membership, so they get no shop access. Better Auth keeps sole ownership of its tables.

The data model's ticket and line `revision`, original promise, line progress, and action sequence are left out until a feature changes or syncs tickets.

### API

| Request                                | Allowed session                           | Result                                                                                                                                                    |
| -------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /shop-session`                    | Active membership with a `SessionContext` | Membership ID, shop ID, name, time zone, roles and context                                                                                                |
| `GET /rates/current`                   | `shop` context, `counter`                 | List version, with service ID, label, unit and rate for each service                                                                                      |
| `POST /tickets`                        | `shop` context, `counter`                 | The saved ticket. Body: `actionId`, `membershipId`, `rateListVersion`, `customerName`, `customerPhone?`, `promisedAt`, `lines: { serviceId, quantity }[]` |
| `GET /tickets/by-reference/:reference` | `shop` context, `counter` or `processing` | The ticket and its lines, or `404 NOT_FOUND`                                                                                                              |
| `GET /actions/:actionId`               | `shop` context, `counter`                 | The action and its ticket, or `404 NOT_FOUND`                                                                                                             |

- The API takes shop and provider from the session's membership, never from the request.
- No session returns `401 UNAUTHORIZED`. A signed-in user without the needed membership, role or context gets `403 FORBIDDEN`. Another shop's record returns the same `404` as a missing one.
- Invalid input returns `400 BAD_REQUEST`. Two new codes return status 409: `ACTION_CONTENT_MISMATCH`, with the existing ticket's reference in `details`, and `RATES_CHANGED`.
- `membershipId` is the person the page was opened by. If someone else is signed in by then, `POST /tickets` returns `409 SESSION_CHANGED` and saves nothing.
- These responses send `Cache-Control: no-store`.

### Saving a ticket

In one PostgreSQL transaction:

1. Check that the membership is active and has the role and session context.
2. Lock the shop's row, so saves in one shop run one at a time.
3. Look for the action ID in this shop. If the content matches, return the original ticket. If not, return `ACTION_CONTENT_MISMATCH`.
4. Check that `rateListVersion` is current. If not, return `RATES_CHANGED`.
5. Check that the promise is later than now, then price the lines from the stored rates.
6. Take the next ticket number, then save the ticket, its lines and the action.

If two requests with the same action ID arrive together, the second waits for the lock, then finds the first one's action and returns its ticket.

## Invariants

- One action ID creates at most one ticket in a shop, whatever the number of retries, tabs or lost replies.
- A ticket, its lines and its action are saved together or not at all. A ticket has at least one line.
- The API reports success only after the transaction commits. The browser says "Saved" only after that reply or a successful action lookup.
- The browser never queues a save. TanStack Query pauses mutations while offline and sends them on reconnect by default, so the intake mutation must set `networkMode: "always"` and must not retry by itself.
- Each line costs `quantity × rate` for pieces, or `floor((quantity × rate + 50) / 100)` for weight. The total is the sum of the rounded lines. All values are integers.
- A saved ticket's label, rates, amounts and total don't change when a newer rate list appears.
- A ticket reference is never reused in its shop.
- Nobody can read or write another shop's records. An absent membership or session context denies access.
- Customer details never appear in browser storage, logs or action records. The action stores only a content fingerprint.
- Existing sign-in, sign-out and `GET /users/me` behavior stays the same.

## Edge cases and open decisions

| Starting condition or event                                           | Expected behavior                                                                                                                                                                                              | Decision owner if unresolved                                                |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Name is blank, or there are no lines                                  | Show the error beside the field. Save nothing.                                                                                                                                                                 | Settled in IN-01                                                            |
| Phone number is blank                                                 | Save the ticket without one.                                                                                                                                                                                   | Settled in IN-01                                                            |
| Quantity is zero, negative, a fractional piece, or finer than 0.01 kg | Reject it. Never round the entered quantity.                                                                                                                                                                   | Settled in RATE-01                                                          |
| Request includes its own price or total                               | Ignore it and use the stored rate.                                                                                                                                                                             | Settled in RATE-01                                                          |
| Line amount or total is above 2,147,483,647                           | Reject it with `400`. Save nothing.                                                                                                                                                                            | Proposed; the data model requires overflow to be rejected                   |
| Rates changed after the form opened                                   | Save nothing. Keep the entries, show the new total and ask staff to confirm it.                                                                                                                                | Proposed in architecture §3                                                 |
| Browser is disconnected                                               | Disable Save and say why. Label a ticket still on screen with its last confirmed time.                                                                                                                         | Proposed in WEB-02                                                          |
| Save gets no reply, times out, or returns a 5xx error                 | Show "Outcome unknown", disable a new save and look up the action. If the ticket is found, show it. While the lookup fails, keep "Outcome unknown" and offer "Check again".                                    | Proposed in WEB-02                                                          |
| Page reloads with a pending action ID                                 | Look up that ID before showing an empty form.                                                                                                                                                                  | Proposed in WEB-02                                                          |
| Lookup finds nothing                                                  | Say that no save was found and allow saving again **with the same action ID**. The first request may still be on its way, so a new ID could create a duplicate. After a reload, staff enter the details again. | Proposed here                                                               |
| Same action ID arrives with different content                         | Save nothing new. Show the ticket already saved, and let staff start a new ticket with a new ID once they confirm it's a different order.                                                                      | Rejection proposed in architecture §4; the new-ticket step is proposed here |
| Session expires before saving                                         | API returns `401` and saves nothing. Clear customer details, ask for sign-in and keep the pending action ID.                                                                                                   | Sign-in settled in WEB-02; clearing the form is proposed here               |
| Staff signs out, then someone presses Back                            | Clear cached queries at sign-out. Recheck the session if the browser restores the page from memory. Show sign-in, with no ticket details.                                                                      | Proposed in SEC-01                                                          |
| Another tab is open at sign-out                                       | Clear its ticket details on its next `401`, at the latest when the tab regains focus.                                                                                                                          | Proposed here                                                               |
| Someone else signs in from another tab                                | Tabs still showing the previous person's work clear it and load the new person's page, when the tab regains focus.                                                                                             | Added after review                                                          |
| Someone else signs in, and Save is pressed on the first person's page | Save nothing, so the ticket isn't recorded in the wrong name. Clear the page and load the new person's.                                                                                                        | Added with spec 002                                                         |
| Staff leave the page while a save has no answer                       | Keep the pending action ID. When they return, show the ticket that was saved.                                                                                                                                  | Added after review                                                          |
| Sign-out gets no reply                                                | Check the session again. If it has ended, show sign-in. If that can't be checked, say "You may still be signed in".                                                                                            | Added after review                                                          |
| Someone creates an account through the open sign-up endpoint          | They get no membership and `403` on every shop endpoint. Public sign-up stays open during this trial and is disabled when owners can add staff. That later change needs its own test.                          | Settled at approval                                                         |
| Browser must be recognised as being at the shop                       | For this trial only, a script marks the session. **Open:** what verifies this in real use? Blocks live use, not this trial. Needs a test once decided.                                                         | Product and security                                                        |
| Remote owner opens a ticket                                           | Deny with `403`, because the owner view isn't built and must leave out contact details. The dashboard spec will add its own read access.                                                                       | Proposed here; the later view is confirmed in OWNER-01                      |
| Promised time is in the past                                          | Reject any promise that is not later than the time of intake. A repeat of an already saved action still returns its ticket after the promise has passed.                                                       | Settled at approval                                                         |
| Tab closes while the outcome is unknown                               | The pending ID is lost, and staff can only find the ticket if they know its reference. Accepted for this trial with synthetic data only. Name search must exist before shop use.                               | Settled at approval                                                         |
| Interface language, number format and shop time zone                  | English text, `Rp54,000` and decimal points, with `Asia/Jakarta` as trial data. The shop's own language, format and time zone must be chosen before shop use.                                                  | Settled at approval for this trial                                          |
| Shared-computer session timeout                                       | Keep Better Auth's default for this trial. **Open:** the timeout for shop use. Needs a test once decided.                                                                                                      | Product and security                                                        |

The remaining open questions block live use, not the acceptance tests below.

References use a server prefix and a per-shop number, such as `W-0001`. The `W` prefix leaves room for the separate phone prefixes in the data model. Lookup ignores letter case and surrounding spaces.

## Acceptance tests

Trial data for shop A, time zone `Asia/Jakarta`, rate list 1: Cuci Setrika Rp7,000/kg, Bed Cover Rp25,000/piece, Setrika Saja Rp4,000/kg. Rate list 2 changes Cuci Setrika to Rp8,000/kg.

**The example order** is customer "Ibu Sari", no phone number, promised 28 December 2026 at 14:00 shop time, with 3 kg Cuci Setrika, 1 Bed Cover and 2 kg Setrika Saja.

Checks:

- **API:** `apps/backend/test/tickets.e2e-spec.ts`, plus `apps/backend/src/modules/tickets/services/create-ticket.service.spec.ts` for a promise equal to now
- **Price:** `apps/backend/src/modules/tickets/services/quote-ticket.spec.ts`
- **Form:** `apps/frontend/src/components/tickets/intake.spec.tsx`
- **Sign-out and other tabs:** `apps/frontend/src/components/shop/shop-layout.spec.tsx`
- **Offline requests:** `apps/frontend/src/lib/services/api/tickets/tickets.queries.spec.tsx`
- **Browser:** manual steps against production builds of both apps in headless Chrome 151 on Linux (WSL2)

| ID  | Given                                                                           | When                                                                             | Then                                                                                                                              | Verification                               |
| --- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| A1  | Counter staff in a `shop` session, rate list 1                                  | They save the example order                                                      | The page shows "Saved", a reference, and lines of Rp21,000, Rp25,000 and Rp8,000 with a total of Rp54,000                         | Pass: API, Browser                         |
| A2  | The ticket from A1                                                              | Staff reload and look up its reference in lowercase                              | The same ticket shows "Ibu Sari", three lines, Rp54,000 and 28 December 2026, 14:00. The stored promise is `2026-12-28T07:00:00Z` | Pass: API, Browser                         |
| A3  | Rate Rp7,050/kg                                                                 | 0.01 kg is priced                                                                | The amount is Rp71                                                                                                                | Pass: Price                                |
| A4  | A ticket saved at Rp54,000, then rate list 2 is added                           | Staff open the old ticket                                                        | It still shows Rp7,000/kg and Rp54,000                                                                                            | Pass: API                                  |
| A5  | Rate list 2 is current                                                          | Staff save the example order                                                     | The total is Rp57,000                                                                                                             | Pass: API                                  |
| A6  | A form opened with rate list 1, then rate list 2 is added                       | Staff press Save                                                                 | API returns `RATES_CHANGED` and ticket count is unchanged. The form keeps its entries and asks to confirm Rp57,000                | Pass: API, Form                            |
| A7  | A valid request with an added `totalIdr: 1`                                     | It is sent straight to the API                                                   | The saved total is Rp54,000                                                                                                       | Pass: API                                  |
| A8  | Requests with a blank name, no lines, quantity 0, −1 or 100.5                   | Each is sent straight to the API                                                 | Each returns `400 BAD_REQUEST`. Ticket, line and action counts are unchanged                                                      | Pass: API                                  |
| A9  | The intake form                                                                 | Staff enter 3.005 kg, or 1.5 Bed Cover                                           | An error linked to that quantity appears, and no request is sent                                                                  | Pass: Form                                 |
| A10 | A rate of Rp2,000,000,000/piece                                                 | Staff save 2 pieces                                                              | API returns `400 BAD_REQUEST` and saves nothing                                                                                   | Pass: API                                  |
| A11 | Two orders for "Ibu Sari"                                                       | Both are saved with different action IDs                                         | Two tickets exist with different references                                                                                       | Pass: API                                  |
| A12 | Processing-only staff in a `shop` session                                       | They send a valid `POST /tickets`                                                | API returns `403 FORBIDDEN` and ticket count is unchanged                                                                         | Pass: API                                  |
| A13 | A `remote` session for an owner who also has the counter role                   | They send a valid `POST /tickets`                                                | API returns `403 FORBIDDEN` and ticket count is unchanged                                                                         | Pass: API                                  |
| A14 | An owner without the counter role in a `shop` session                           | They send a valid `POST /tickets`                                                | API returns `403 FORBIDDEN` and ticket count is unchanged                                                                         | Pass: API                                  |
| A15 | A saved ticket and a `remote` owner session                                     | They send `PATCH`, `PUT` and `DELETE` to `/tickets/:id`                          | Each returns `404`, because no edit route exists. The ticket is unchanged                                                         | Pass: API                                  |
| A16 | Counter staff of shop B                                                         | They request shop A's reference and action ID                                    | Both return `404 NOT_FOUND` with no shop A details                                                                                | Pass: API                                  |
| A17 | Counter staff of shop B                                                         | They save a line using shop A's service ID                                       | API returns `400 BAD_REQUEST` and saves nothing                                                                                   | Pass: API                                  |
| A18 | A newly signed-up account, and separately a member whose session has no context | Each calls every endpoint in the API table                                       | Every response is `403 FORBIDDEN`                                                                                                 | Pass: API                                  |
| A19 | Counter staff with a valid session                                              | Their membership becomes inactive and they send a valid `POST /tickets`          | API returns `403 FORBIDDEN` and ticket count is unchanged                                                                         | Pass: API                                  |
| A20 | An expired session                                                              | Its cookie is sent with a valid `POST /tickets`                                  | API returns `401 UNAUTHORIZED` and ticket count is unchanged                                                                      | Pass: API                                  |
| A21 | A completed form                                                                | The browser goes offline, staff try to save, then it reconnects                  | Save is disabled with a reason. No request is sent, even after reconnecting, and ticket count is unchanged                        | Pass: Form, Browser                        |
| A22 | A proxy that drops the reply after the API commits                              | Staff save the example order                                                     | The page shows "Outcome unknown" and Save is disabled until the lookup answers                                                    | Pass: Form, Browser                        |
| A23 | The unknown outcome in A22, with lookups also blocked                           | The connection is restored and staff reload                                      | The saved ticket and its reference appear. The database has one ticket, three lines and one action                                | Pass: Browser                              |
| A24 | A saved action, after rate list 2 is added                                      | The identical request is sent again                                              | It returns the original reference and Rp54,000. Ticket count is unchanged                                                         | Pass: API                                  |
| A25 | A saved action                                                                  | The same ID is sent with 4 kg instead of 3 kg                                    | API returns `ACTION_CONTENT_MISMATCH` with the original reference. The ticket is unchanged                                        | Pass: API                                  |
| A26 | No saved action                                                                 | Two identical requests with one action ID are sent at the same time              | Both return the same reference. One ticket and one action exist                                                                   | Pass: API                                  |
| A27 | A pending action ID that the API doesn't know                                   | Staff reload, enter the order again and save                                     | The request uses the pending action ID, not a new one                                                                             | Pass: Form                                 |
| A28 | A save that fails after the ticket row is written, before commit                | The transaction rolls back                                                       | No ticket, line or action exists, and the next save still gets a unique reference                                                 | Pass: API                                  |
| A29 | A ticket on screen                                                              | Staff sign out and press Back                                                    | The sign-in page appears with no name, reference or total                                                                         | Pass: Browser                              |
| A30 | A ticket on screen in tab 2                                                     | Staff sign out in tab 1 and return to tab 2                                      | Tab 2 clears the ticket and shows sign-in                                                                                         | Pass: Browser                              |
| A31 | An unknown outcome                                                              | A reviewer inspects browser storage and backend logs                             | They contain the shop and action IDs, but not "Ibu Sari" or line details                                                          | Pass: Browser                              |
| A32 | The sign-in page and intake form                                                | Staff complete A1 using only the keyboard                                        | Focus is always visible, and the ticket is saved                                                                                  | Pass: Browser                              |
| A33 | Existing accounts and sessions                                                  | The migration is applied and the existing tests run                              | All current authentication tests pass                                                                                             | Pass: `apps/backend/test/auth.e2e-spec.ts` |
| A34 | The example order with a promise equal to or before the current time            | It is sent straight to the API                                                   | API returns `400 BAD_REQUEST` and saves nothing                                                                                   | Pass: API                                  |
| A35 | A saved action whose promise has since passed                                   | The identical request is sent again                                              | It returns the original ticket                                                                                                    | Pass: API                                  |
| A36 | An unknown outcome                                                              | Staff close the tab and open the app in a new one                                | An empty intake form appears with no unknown-outcome message                                                                      | Pass: Browser                              |
| A37 | A completed form opened by one person                                           | Someone else signs in from another window, and Save is pressed on the first page | API returns `409 SESSION_CHANGED` and ticket count is unchanged. The page clears the entries                                      | Pass: API, Browser                         |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md), [backend guide](../apps/backend/AGENTS.md) and [frontend guide](../apps/frontend/AGENTS.md). Use the `add-backend-feature`, `add-api-query` and `add-form` skills.
  - `bun run lint:fix`
  - `bunx turbo run lint format:check check-types test build --ui=stream`
  - `bun run --cwd apps/backend test:e2e` (needs PostgreSQL)
- Evidence, 25 December 2026: A1 to A37 pass. A37 was added with spec 002, which found the problem.
  - Browser checks used synthetic data and counter staff in `shop` sessions. A1 and A32 were done with the keyboard only.
  - For A22 and A23, replies to the save and its lookups were dropped after the commit. After a reload with the connection restored, the page showed the saved ticket. The database had gained one ticket, three lines and one action.
  - Leaving during a save, a different person signing in from another tab, and confirming changed rates also passed in the browser.
- Known limit: `GET /tickets/by-reference/%00` returns 500 instead of 404. It takes a hand-written URL, and nothing is read or changed.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

- **Trial scripts.** `apps/backend/scripts/seed-trial.ts` creates accounts through Better Auth and reads their password from the environment. `apps/backend/scripts/mark-session.ts` sets a session's context. Both refuse to run when `NODE_ENV` is `production`. No HTTP endpoint may set the context.
- **Dropped replies.** A22 and A23 use a small local proxy, `scripts/drop-reply-proxy.mjs`. It forwards the save, waits for the API's reply, then closes the browser's connection without passing it on. Stopping the network before the API replies wouldn't prove that the ticket was committed.
- **What passing proves.** It answers the stage 0A question of whether Prisma and Better Auth meet the session and transaction needs. It doesn't approve live use. A15 only proves that no edit route exists, so remote edit denial needs its own test when ticket corrections are built.
