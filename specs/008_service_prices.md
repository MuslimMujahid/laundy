# Service prices set by the owner

Status: Approved on 26 December 2026 under the standing agreement to recommended answers, with the recommended answer to every open question  
Owner: Shop owner for the price rules (role proposed in the [implementation plan](../docs/IMPLEMENTATION_PLAN.md))  
Context: Stage 1 of the [implementation plan](../docs/IMPLEMENTATION_PLAN.md), check R2 and the price part of W1. Requirements: [RATE-01, WEB-01, OWNER-01](../docs/PRD.md). Records: [data model §4](../docs/DATA_MODEL.md). Builds on the rate lists of [001 Ticket intake](001_ticket_intake.md).

Missing prerequisites for real use: a real way to tell that a session is at the shop or is the owner elsewhere, with a second sign-in factor. Today only a trial script marks sessions. Adding staff comes in the next spec.

Names of endpoints, fields and error codes below are **proposed**.

## Goal and scope

- User and job: The owner needs to change what a service costs without touching orders that customers already agreed to.
- Observable outcome: The owner opens Prices, changes a price, and the next order uses it. Every saved ticket keeps its own prices.
- In scope:
  - Seeing the current prices, when they were set and by whom.
  - Changing prices, adding a service, and no longer offering a service, saved together as one new price list.
  - Setting the first prices of a shop that has none.
- Out of scope:
  - Renaming a service or changing its unit. The owner stops offering it and adds a new one, so older lists keep their meaning.
  - Prices that start on a later date, discounts, and a minimum charge.
  - A page with earlier price lists. They stay in the database.

## Data model

| Field or state                                                           | Type and allowed values                                            | Default, owner, and lifetime                                                                         |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `RateList.membershipId`, `sessionId`, `actionId` and `fingerprint` (new) | Who set the list, in which session, with which request and content | All four set, or all empty for a list made when the shop was set up. An action ID is unique per shop |
| `RateList.version`                                                       | Whole number from 1                                                | One higher than the list before it. The highest is current, as in spec 001                           |
| `Rate.amountIdr`                                                         | Whole rupiah from 1 to 10,000,000, for one kilogram or one piece   | Written once with its list, never changed                                                            |
| `Service`                                                                | Name of 1 to 60 characters, unit `kg` or `piece`                   | Written once. A service is offered while the current list has a rate for it                          |

Existing lists get empty values in the new columns and are otherwise unchanged. Tickets aren't touched.

### API

| Request       | Allowed session                        | Result                                                                                                                                                        |
| ------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /rates`  | `owner`, in `shop` or `remote` context | `200` with `{ version, setAt, staffName, services: [{ serviceId, label, unit, amountIdr }] }`. Without any list: version 0 and no services                    |
| `POST /rates` | `owner`, in `shop` or `remote` context | `201` with the same shape. Body: `{ actionId, membershipId, expectedVersion, prices: [{ serviceId, amountIdr }], newServices: [{ label, unit, amountIdr }] }` |

- `prices` names every current service that stays. One that is left out is no longer offered.
- A list based on an old version gets `409 RATES_CHANGED`. The same action ID with other content gets `409 ACTION_CONTENT_MISMATCH`. A repeat of the same request returns the current prices and changes nothing.
- `400 BAD_REQUEST` for no change, no services at all, more than 100 services, a service that isn't in the current list or appears twice, a name already in the new list, and an invalid name, unit or price. Two names are the same if they differ only in letter case or spaces.
- `GET /rates/current` for counter staff stays as it is.
- Saving locks the shop, as intake does. Access is read again after the lock.

## Invariants

- Only an owner sets prices, and only for their own shop.
- A saved ticket keeps its names, units, prices and total, whatever happens to the prices.
- A price list never changes after it is saved, and its version is never used again.
- A ticket is always quoted from one complete list. An order quoted from an older list isn't saved until staff agree to the new total.
- One request makes at most one list, also when its reply is lost.

## Edge cases and open decisions

| Starting condition or event                                 | Expected behavior                                                                                                         | Decision owner if unresolved |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| An owner away from the shop                                 | May change prices.                                                                                                        | Settled in OWNER-01          |
| Phone-only and hybrid shops                                 | The owner sets prices here too. Phones take the new list when they connect.                                               | Settled in OWNER-01, RATE-01 |
| Counter staff are typing an order when the price changes    | Saving is refused, the new total is shown, and staff confirm it with the customer. Built in spec 001.                     | Settled in RATE-01           |
| An order contains a service that is no longer offered       | The save is refused as above, and the service is gone from the form.                                                      | Settled at approval          |
| Correcting an old ticket after a price change               | Uses the price from intake, as in spec 007.                                                                               | Settled in EXC-01            |
| Two owners, or two tabs, save at once                       | The first counts. The second is told that the prices changed, sees the new ones, and keeps what was typed to compare.     | Settled at approval          |
| A price of 0, or a mistyped one                             | 0 is refused, and so is more than Rp10,000,000. Before saving, the page lists each change as old and new price.           | Settled at approval          |
| The reply to a save is lost                                 | The page says "Outcome unknown" and offers "Check again", which sends the same request once more. It can only count once. | Settled in WEB-02            |
| The page is reloaded or closed while the outcome is unknown | It loads the current prices, which show whether the save went through.                                                    | Settled at approval          |
| Disconnected                                                | Nothing can be saved, and nothing is kept to send later.                                                                  | Settled in WEB-02            |

## Acceptance tests

Trial data is that of [spec 001](001_ticket_intake.md): Cuci Setrika at Rp7,000/kg, Bed Cover at Rp25,000/piece, Setrika Saja at Rp4,000/kg. W-0001 is 3 kg, 1 piece and 2 kg, Rp54,000 in total.

Checks:

- **API:** `apps/backend/test/rates.e2e-spec.ts` (planned)
- **Page:** `apps/frontend/src/components/prices/prices.spec.tsx` (planned)
- **Browser:** manual steps against production builds of both apps, recorded with browser and OS

| ID  | Given                                                         | When                                                                                                                                           | Then                                                                                                                                | Verification       |
| --- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| A1  | W-0001 is saved                                               | The owner changes Cuci Setrika to Rp8,000, and staff take in the same order again                                                              | W-0001 still shows Rp7,000 and Rp54,000 after a reload. The new ticket shows Rp8,000 and Rp57,000                                   | API, Browser       |
| A2  | The current prices                                            | The owner opens Prices                                                                                                                         | Every service shows its unit and price. After a change, the page also shows the owner's name and the time                           | API, Page, Browser |
| A3  | Prices is open                                                | The owner types a new price                                                                                                                    | The page lists "Cuci Setrika: Rp7,000 to Rp8,000" before anything is saved                                                          | Page               |
| A4  | The current prices                                            | The owner adds "Sprei" at Rp10,000/piece and stops offering Setrika Saja                                                                       | Intake offers Sprei and no longer Setrika Saja. An earlier ticket with Setrika Saja is unchanged                                    | API, Page, Browser |
| A5  | A shop without prices                                         | The owner adds the first service                                                                                                               | It becomes version 1, and staff can take in an order                                                                                | API, Page          |
| A6  | The current prices                                            | A save has no change, no services, an unknown or repeated service, a name that exists in other letter case, or a price of 0, 1.5 or 10,000,001 | API returns `400` for each, the page explains what is wrong, and the version stays the same                                         | API, Page          |
| A7  | Counter staff, processing staff and a session without context | Each reads and saves prices                                                                                                                    | Every response is `403 FORBIDDEN`. An expired session gets `401 UNAUTHORIZED`. Nothing changes. The page offers them no Prices link | API, Page          |
| A8  | A `remote` owner                                              | They read and save prices                                                                                                                      | Both succeed                                                                                                                        | API, Page          |
| A9  | Shops A and B, also of the same provider                      | The owner of A saves with a service of B                                                                                                       | API returns `400`. B's prices are unchanged                                                                                         | API                |
| A10 | Two pages opened at the same version                          | Both save                                                                                                                                      | The second gets `409 RATES_CHANGED`. The page shows the new prices and says that nothing was saved                                  | API, Page          |
| A11 | Two different saves                                           | They are sent at the same moment, 20 times over                                                                                                | Each time exactly one succeeds, and versions have no gaps or repeats                                                                | API                |
| A12 | A save and an order quoted at the old price                   | Both are sent at the same moment, 20 times over                                                                                                | The order is either saved at the old price or gets `409 RATES_CHANGED`. No ticket mixes two lists                                   | API                |
| A13 | The same save                                                 | It is sent twice at the same moment, then once with other content                                                                              | One new version. The repeat gets `201`, the changed content `409 ACTION_CONTENT_MISMATCH`                                           | API                |
| A14 | The reply to a save is lost                                   | The owner presses "Check again"                                                                                                                | The page shows the new prices as saved, and there is one new version                                                                | Page, Browser      |
| A15 | One owner's open page                                         | Someone else signs in, and prices are saved from the first page                                                                                | API returns `409 SESSION_CHANGED`, and nothing changes                                                                              | API                |
| A16 | A database error after the list row is written                | The transaction ends                                                                                                                           | The earlier list is still current and complete                                                                                      | API                |
| A17 | Prices is open                                                | The owner changes a price, adds a service and stops offering one, using only the keyboard                                                      | Focus is always visible, never lost, and the result is announced                                                                    | Page, Browser      |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md), [backend guide](../apps/backend/AGENTS.md) and [frontend guide](../apps/frontend/AGENTS.md). Use the `add-backend-feature`, `add-api-query`, `add-form` and `handling-failures` skills.
  - `bun run lint:fix`
  - `bunx turbo run lint format:check check-types test build --ui=stream`
  - `bun run --cwd apps/backend test:e2e` (needs PostgreSQL)
- Evidence for review: A1 to A17 not run.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

- **Why the whole list is sent.** The server compares it with the current one under the lock, so a price that someone else changed can't slip through unnoticed.
- **Why removing isn't deleting.** Tickets and older lists point to the service, so its row stays. Adding the same name later makes a new service.
