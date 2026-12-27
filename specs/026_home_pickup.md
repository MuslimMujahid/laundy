# Home pickup

Status: Approved on 27 December 2026. The project owner asked for pickup that each shop can turn on or off, accepted the rules in [PICK-01](../docs/PRD.md), and approved the specs of these additions in advance  
Owner: Shop owner and product  
Context: Requirements: [PICK-01, DELIV-01, RATE-01, IN-01](../docs/PRD.md). Builds on [001 Intake](001_ticket_intake.md) and [025 Home delivery](025_home_delivery.md), whose settings and fees it shares.

"Pickup" here always means home pickup (jemput). A customer who collects laundry at the shop is a "collection", as before.

## Goal and scope

- User and job: A customer calls and asks the shop to fetch their laundry. Counter staff want to know where to go and when, and which bags still have to be weighed.
- Observable outcome: Staff save a request with a number, an address and an agreed time. When the bag is in the shop they weigh it and make the order, with the request already filled in. One request never becomes two orders.
- In scope: The owner's switch, requests and their states, a page for counter staff, a paper for whoever fetches the bag, the step to an order, and its fee.
- Out of scope: Requests that customers send themselves, who fetches the bag and routes, a price or a finish time at the door, messages about a request, search by the number of a request, and the Android app.

## Data model

| Field or state                          | Type and allowed values                                     | Default, owner, and lifetime                                                               |
| --------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `delivery_settings.offersPickup`        | Boolean                                                     | Off until an owner turns it on. Saved in the same version as `offersDelivery` and the fees |
| `pickup.number`                         | Integer from 1, shown as `J-0001`                           | The shop's next one. Never used again, also not after a restore                            |
| `pickup.customerName`, `.customerPhone` | As on a ticket. Both required                               | Staff can change them while the request is open                                            |
| `pickup.address`, `.note`               | 1 to 300 characters, and up to 200 or empty                 | The same                                                                                   |
| `pickup.pickupAt`                       | A time, later than when it was agreed                       | The same                                                                                   |
| `pickup.state`                          | `requested`, `at_shop`, `ordered` or `cancelled`            | Starts as `requested`                                                                      |
| `pickup.revision`                       | Integer from 1                                              | Goes up with every change                                                                  |
| `pickup_change`                         | Kind, the values after it, or the reason, with who and when | One for each action. Never changes                                                         |
| `ticket.pickupId`                       | A request of this shop                                      | Unique. Empty for an order that was brought to the shop                                    |

```
requested ──bag arrives──▶ at_shop ──weighed──▶ ordered
    │  └────────────────weighed at once─────────▶
    └──────────────┬───────────┘
                   ▼
               cancelled (with a reason)
```

## Behavior

**Settings.** The owner's page for home delivery also has the switch for home pickup. Each works without the other. One list of fees covers home pickup, home delivery or both. At least one fee is needed while either is on.

**A request.** Counter staff at the shop save a name, a phone number, an address, how to find it, and the agreed time. It has no price and no promise. A customer who has been here before is suggested, with the address of their last pickup or delivery.

**The page "Home pickups"** is for counter staff. It shows bags that wait to be weighed first, then requests whose time has passed, those for today, and later ones. Requests that ended today stay at the bottom. It refreshes like the ticket lists. A late request never counts as a late order.

**Changing and cancelling.** Staff can change an open request, for example when nobody was home. Cancelling needs a reason. An action based on an older version of the request is refused.

**The paper.** Staff can print a slip for whoever fetches the bag. It has the number, name, phone number, address, note and time. The number goes on the bag until the order has its own.

**Becoming an order.** "Weigh and make the order" opens the normal intake, with the name, phone number and address filled in. Staff can still change them. The order gets one fee: for the pickup alone, or the fee of its delivery for both ways. Saving the order ends the request in the same transaction. The order keeps the number of the request. After saving, the page says to replace the number on the bag.

**Changing the order later.** When an unpaid order that was fetched is switched to collection, it keeps a fee, and staff can choose another one. All other rules are those of spec 025.

**Turned off.** No new request can be saved. The page stays in the menu until the last open request has ended. Those can still become orders, with a fee from the list.

## Invariants

- One request becomes at most one order. The database refuses a second.
- A request is either open, became an order or was cancelled. It never opens again.
- Only counter staff at the shop see and change requests. No other shop can.
- Names, phone numbers, addresses and reasons never appear in logs, addresses of pages, or on the owner's pages elsewhere.

## Edge cases and open decisions

| Starting condition or event                                                   | Expected behavior                                                                            | Decision owner if unresolved |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------- |
| The reply to a saved order is lost                                            | As in spec 001: the page finds out, and a repeat returns the same order                      | Settled in PICK-01           |
| Two colleagues weigh the same bag                                             | The first order counts. The second gets 409 `PICKUP_CHANGED` and is told to look at the list | Settled in PICK-01           |
| The request is cancelled while a colleague fills in the order                 | 409 `PICKUP_CHANGED`, and nothing is saved                                                   | Settled here                 |
| The order is cancelled afterwards                                             | The request stays ended. Staff take in a new order, without the request                      | Settled here                 |
| The bag is weighed right away                                                 | Staff can skip "The bag is here"                                                             | Settled here                 |
| The owner turns pickup off, or saves other fees, while staff fill in the page | 409 `DELIVERY_CHANGED`. Staff choose again                                                   | Settled here                 |
| The list has no fees any more, because both are off                           | The order has no fee                                                                         | Settled here                 |
| A paid order that was fetched is switched to delivery                         | Only for the same amount, as in spec 025                                                     | Settled in spec 025          |
| A restore loses requests                                                      | New ones start far above the old numbers, so no bag has the number of another                | Settled here                 |

## Acceptance tests

| ID  | Given                                                                                 | When                                                                                   | Then                                                                                                                           | Verification                    |
| --- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- |
| P1  | A shop that never turned it on, or turned it off                                      | A request is sent                                                                      | 409, and nothing saved. No page shows anything of it unless a request is open                                                  | `pickups.e2e-spec.ts`, UI tests |
| P2  | Home pickup is on                                                                     | A request is saved without a name, phone number, address or time, or for the past      | 400 for each. A complete one gets `J-0001`, the next one `J-0002`                                                              | `pickups.e2e-spec.ts`, UI tests |
| P3  | An open request                                                                       | It is changed, arrives and is cancelled, each sent twice                               | One effect each, all of them in its history. The same action with other content is a 409                                       | `pickups.e2e-spec.ts`           |
| P4  | A request that a colleague changed or ended                                           | It is changed, received or cancelled from the older page                               | 409 `PICKUP_CHANGED`, and nothing changes                                                                                      | `pickups.e2e-spec.ts`           |
| P5  | A bag at the shop                                                                     | It becomes an order, and the request is sent again                                     | One order with the fee and the number of the request. The repeat returns the same order                                        | `pickups.e2e-spec.ts`           |
| P6  | One request                                                                           | Two orders are sent at the same moment, or an order and a cancellation                 | One counts                                                                                                                     | `pickups.e2e-spec.ts`           |
| P7  | Fees of Rp0 and Rp10,000                                                              | Orders are saved for pickup alone, for both, without a fee, and with both kinds of fee | One fee in the total. Missing or double fees are a 400                                                                         | `pickups.e2e-spec.ts`           |
| P8  | An unpaid order that was fetched, and a paid one                                      | Each is switched to delivery and back                                                  | A fee always stays, and the total follows until it was paid                                                                    | `pickups.e2e-spec.ts`           |
| P9  | Processing staff, an owner without the counter role, an owner elsewhere, another shop | Each reads and changes requests                                                        | 403 or 404, and nothing changes                                                                                                | `pickups.e2e-spec.ts`           |
| P10 | Requests in every state                                                               | The list, the ticket lists and the overview are loaded                                 | Open ones by time and today's ended ones. None in the ticket lists, their counts or the overview                               | `pickups.e2e-spec.ts`           |
| P11 | A backup with requests                                                                | It is restored                                                                         | The next number is far above the last one, and open requests can still become orders                                           | `recovery.e2e-spec.ts`          |
| P12 | The pages at 1440 and 390 px                                                          | Staff save a request, receive the bag and make the order                               | Each step is possible with the keyboard and by name, nothing overflows, and a lost reply never makes a second request or order | UI tests, browser               |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md). `bun run --cwd apps/backend test:e2e pickups`, `bun run --cwd apps/frontend test`.
- Migration: only adds tables, columns and an enum. Existing settings offer no pickup.
- When expected behavior changes, update the affected criterion and its check in the same review.
- Evidence for review, on 27 December 2026: P1 to P12 pass, and all 726 backend end-to-end tests passed in one run. The migration ran on a copy of the trial shop's data. In the browser, at 1440 and 390 px, with English and Indonesian texts: requests were saved, one was cancelled, and one that was late was received, weighed and made into an order with one fee for both ways. That order was switched to collection with another fee, and its history showed both. Opening the old request again led to the order. After the owner turned pickup off, the open request could still be weighed and no new one could be made. The slip, the nota and the paper for the bag were checked as PDF, not on a receipt printer. Lost replies were only simulated in the UI tests, and the keyboard was not tried by hand.
