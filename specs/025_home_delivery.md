# Home delivery

Status: Approved on 27 December 2026. The project owner asked for delivery that each shop can turn on or off, accepted the rules in [DELIV-01](../docs/PRD.md), and approved the specs of these additions in advance  
Owner: Shop owner and product  
Context: Requirements: [DELIV-01, OUT-01, EXC-01, MSG-01, IN-01, REPORT-01](../docs/PRD.md). Builds on [005 Collection](005_collection.md), [007 Corrections and cancellation](007_corrections_and_cancellation.md) and [024 Promos](024_promos.md). [026](026_home_pickup.md) uses the same settings and fees.

Names of endpoints, fields and page texts below are as built.

## Goal and scope

- User and job: A customer wants their laundry brought home. Counter staff want to know what has to leave when, and who has it. The owner wants no unpaid laundry on the road, and to know what never arrived.
- Observable outcome: In a shop that offers it, staff choose home delivery and a fee at intake, record who takes the laundry, and record whether it was delivered or brought back. A shop that doesn't offer it sees nothing of this.
- In scope: The owner's switch and fees, the choice at intake and later, departures and results, a list of deliveries, two WhatsApp texts, a paper for the courier, the owner's overview and the reports.
- Out of scope: Home pickup (spec 026), cash at the door, a page for couriers, routes, maps, photos at the door, courier services by API, and the Android app.

## Data model

**The settings of a shop** are saved as a whole and in versions, like prices. The one with the highest version applies. Without any, nothing is offered.

| Field or state                     | Type and allowed values                        | Default, owner, and lifetime                                          |
| ---------------------------------- | ---------------------------------------------- | --------------------------------------------------------------------- |
| `delivery_settings.version`        | Integer from 1                                 | One more with every save. The page sends the version that it showed   |
| `delivery_settings.offersDelivery` | Boolean                                        | Off until an owner turns it on                                        |
| `delivery_fee.name`, `.amountIdr`  | 1 to 60 characters, unique. Rp0 to Rp1,000,000 | 0 to 20 for a version, at least 1 while delivery is on. Never changes |
| Who saved it and when              | Membership, session, action, time              | Kept for every version                                                |

**A ticket** says where it goes now. Its history says where it went before.

| Field or state                                         | Type and allowed values                                                           | Default, owner, and lifetime                            |
| ------------------------------------------------------ | --------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `ticket.deliverAt`, `.deliveryAddress`                 | A time, and 1 to 300 characters                                                   | Both, or neither when the customer collects at the shop |
| `ticket.deliveryNote`                                  | Up to 200 characters                                                              | Optional, only with an address                          |
| `ticket.deliveryFeeId`                                 | A fee of this shop, whose name and amount never change                            | Required with a delivery. The total includes it         |
| `ticket.outAt`                                         | A time                                                                            | Set exactly while a trip has no result                  |
| `delivery_change`                                      | Address, note, time, fee and total, each before and after, and how it was checked | One for each change after intake                        |
| `delivery_trip.courierName`, `.courierId`              | 1 to 60 characters, and the membership if it is someone of the shop               | One trip for each departure                             |
| `delivery_trip.result`, `.receivedBy`, `.returnReason` | `delivered` with who received it, or `brought_back` with a reason                 | Empty while the order is out. Set once                  |

The phone number of a delivery is the customer's phone number on the ticket. There is no second one, so nobody calls the wrong one.

**States.** `out_for_delivery` comes between `ready` and `collected`:

```
ready ──departure──▶ out_for_delivery ──delivered──▶ collected
  ▲                        │
  └──────brought back──────┘
```

A delivered order has the same `collection` as one that was collected, under the action of its result. So the database allows only one, and none without a payment.

**Total.** Services minus discount, plus the fee. The discount never lowers the fee. Rp54,000 − Rp5,400 + Rp10,000 = Rp58,600.

## Behavior

**Settings.** An owner, at the shop or elsewhere, uses the page "Pickup and delivery" under Settings ([027](027_settings_page.md)). It has the switch and the list of fees, and saves both together. A version that isn't the current one is refused with 409.

**At intake.** Staff choose "Collects at the shop" or "Home delivery". A delivery needs a phone number, an address, a planned day and time, and a fee. The planned time can't be before the promised time, when the laundry is finished. If a chosen customer had a delivery before, its address and note are filled in. The sum shows the fee.

**Changing it later.** Counter staff can do this at the shop until the order is ready to leave, and again after it was brought back:

| Order                                           | What can change                                                                                                     |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Unpaid                                          | Collection to delivery or back, the address, note, time and fee. The total follows                                  |
| Paid                                            | The same, as long as the total stays the same. So a delivery can only be added for free, and a fee isn't given back |
| On hold, unchecked, out, collected or cancelled | Nothing                                                                                                             |

Staff have to confirm where a new or changed address comes from: they called the phone number on the order. Without a number on the order, the customer shows the ticket at the shop, and staff add the number. The history keeps which of the two it was, both addresses and both totals.

**Departure.** The conditions of a collection apply: every service ready, paid in full, no open hold, checked after a restore, and the reference compared. Staff choose who takes it. Only the reply to the first request says to hand over the bag. A lost reply shows as unknown until the page has checked.

**Collecting a delivery order at the counter** is refused until staff change it to collection. That way an unpaid fee comes off the total first.

**While it is out**, nobody can collect, correct, cancel, reopen, change or send it. A hold can be opened and settled.

**Result.** "Delivered" needs the name of who received it. "Brought back" needs a reason. Neither is possible while a hold is open. Laundy never decides this by itself.

**Lists.** "Deliveries" has the orders for delivery that are ready or out, by planned time. "Awaiting collection" no longer has them. An order is late for delivery when its planned time has passed and it wasn't delivered. The owner's overview has the same list without names, addresses and phone numbers.

**Messages.** "Received" and "ready" say that the laundry will be brought. "On its way" is sent at the first departure, and is dropped after 3 hours. Nobody gets the same message twice, so after a failed trip staff call to agree on a new time.

**Papers.** The courier's slip has the reference, name, phone number, address, note and planned time. The nota shows the fee and that the order is delivered. The paper for the bag says "ANTAR" with the planned time. Neither has the phone number or the address.

**Reports.** Fees are apart: services minus discounts plus fees is the value. Deliveries planned in the period are counted as in time, late, still open or unknown. A change by staff that changed a total is something to look into.

## Invariants

- One order has at most one payment, one open trip and one handover. The database refuses a second of each.
- No order leaves unpaid, unfinished, on hold or unchecked, by either way.
- The total never changes after the payment.
- Only counter staff at the shop choose, send out and record. Only an owner of the shop changes the settings.
- Addresses, phone numbers, receivers and reasons never appear in logs, in the reports' numbers or in anything that an owner sees from elsewhere, except a reason as in spec 023. The reasons of trips stay at the shop.
- A change based on an older version of the ticket is refused, so nobody leaves with an old address.

## Edge cases and open decisions

| Starting condition or event                                             | Expected behavior                                                                                                 | Decision owner if unresolved |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| The owner turns delivery off, or saves other fees, during an intake     | 409 `DELIVERY_CHANGED`. The page loads the fees again, and staff choose again. Nothing is saved until then        | Settled here                 |
| Delivery is off, and an order still has one                             | It can be sent out, changed or switched to collection. Its own fee can stay. No order can be switched to delivery | Settled in DELIV-01          |
| The fee of an order isn't in the list any more                          | The order can keep it when something else changes                                                                 | Settled here                 |
| The owner corrects the promise to after the planned time                | Allowed. The order shows as late for delivery once that time passes, until staff agree on a new one               | Settled here                 |
| The owner's correction removes the phone number                         | 400 while the order is for delivery                                                                               | Settled here                 |
| A correction changes a weight                                           | The fee stays, and the total includes it                                                                          | Settled here                 |
| Two tabs record "Delivered" for the same trip                           | One handover. The second gets 409 `ALREADY_COLLECTED`                                                             | Settled in DELIV-01          |
| One tab says delivered, another brought back                            | The first counts. The second gets a 409                                                                           | Settled here                 |
| The customer collects an order for delivery that is on the way          | 409 `OUT_FOR_DELIVERY`. Staff call the courier                                                                    | Settled in DELIV-01          |
| The courier has the bag, but the departure wasn't recorded              | Staff record the departure, then the result                                                                       | Settled here                 |
| A restore brings back an order that was out at the backup               | "Nothing changed" and "Paid" leave it out. "Handed over" ends the trip as delivered, without a name               | Settled here                 |
| A restore brings back an order that left after the backup               | After the check, staff record the departure and the result                                                        | Settled here                 |
| A paid order for delivery is cancelled before it leaves                 | All of the money goes back, including the fee                                                                     | Settled in spec 020          |
| A courier leaves the shop's staff                                       | The trip keeps the name                                                                                           | Settled here                 |
| An order is finished before its promised time                           | Its delivery can be planned earlier than that, but never in the past                                              | Settled here                 |
| An address or a note has several lines                                  | They are saved as one line, so that the slip and the history stay readable                                        | Settled here                 |
| A paid order was switched to collection and has to be brought after all | Its own fee is still there, so it can be switched back                                                            | Settled here                 |

## Acceptance tests

| ID  | Given                                                                                 | When                                                                 | Then                                                                                                             | Verification                             |
| --- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| D1  | A shop that never saved settings, or turned delivery off                              | An order with a delivery is sent, or one is switched to it           | 409. Everything else works as before, and no page shows anything of it                                           | `deliveries.e2e-spec.ts`, UI tests       |
| D2  | The Rp54,000 order, 10% off, and a fee of Rp10,000                                    | It is saved and paid                                                 | Total and payment Rp58,600, with address, time and fee                                                           | `deliveries.e2e-spec.ts`                 |
| D3  | An order without phone, address, time or fee, or planned before the promise           | It is sent                                                           | 400 and nothing saved. The page says what is missing beside the field                                            | `deliveries.e2e-spec.ts`, UI tests       |
| D4  | Orders that are unfinished, unpaid, held, unchecked, or for collection                | Each is sent out                                                     | 409, and none is out                                                                                             | `deliveries.e2e-spec.ts`                 |
| D5  | An order that is out                                                                  | Collect, correct, cancel, reopen, change the delivery, or send again | 409 `OUT_FOR_DELIVERY` for each                                                                                  | `deliveries.e2e-spec.ts`                 |
| D6  | An order that is out                                                                  | "Delivered" is sent twice from two tabs at once, and once repeated   | One collection, with the receiver. One 409, and the repeat returns the same                                      | `deliveries.e2e-spec.ts`                 |
| D7  | An order that is out                                                                  | It is brought back, then sent and delivered the next day             | Ready in between. One handover, and both trips in the history                                                    | `deliveries.e2e-spec.ts`                 |
| D8  | A departure and a collection, or two departures, at the same moment                   | Both are sent                                                        | One counts                                                                                                       | `deliveries.e2e-spec.ts`                 |
| D9  | An unpaid order for collection                                                        | It is switched to delivery and back                                  | The total goes up by the fee and down again. Both are in the history. No confirmation is a 400                   | `deliveries.e2e-spec.ts`                 |
| D10 | A paid order                                                                          | A free delivery, a paid one, or a switch to collection               | The free one is added, the paid one refused with 409, and the total never changes                                | `deliveries.e2e-spec.ts`                 |
| D11 | An order that is out, with a dispute                                                  | The result is sent before and after the owner settles it             | 409 `ON_HOLD`, then it counts                                                                                    | `deliveries.e2e-spec.ts`                 |
| D12 | Processing staff, an owner without the counter role, an owner elsewhere, another shop | Each changes, sends out and records                                  | 403 or 404, and nothing changes. Only an owner changes the settings                                              | `deliveries.e2e-spec.ts`                 |
| D13 | Orders that are ready and out, some late                                              | The lists, the overview and their numbers are loaded                 | Deliveries are apart from collections, by planned time. The overview has no name, address or phone number        | `deliveries.e2e-spec.ts`                 |
| D14 | An order with messages                                                                | It is saved, finished, sent out, brought back and sent again         | One of each text, with the delivery texts. A late "on its way" isn't sent                                        | `messages` tests, `message-text.spec.ts` |
| D15 | Two owners who save the settings from the same page, and a lost reply                 | Both are sent                                                        | 409 for the second. The repeat saves nothing more                                                                | `deliveries.e2e-spec.ts`                 |
| D16 | An order that was out at the backup                                                   | The owner records each result of the check                           | Still out, or delivered without a second handover                                                                | `deliveries.e2e-spec.ts`                 |
| D17 | Orders with fees and deliveries on both sides of the planned time                     | The owner opens the report                                           | Services minus discounts plus fees is the value, and late deliveries are counted                                 | `reports.e2e-spec.ts`                    |
| D18 | The pages at 1440 and 390 px                                                          | Staff take in, send out and record. The owner changes the settings   | Each step is possible with the keyboard and by name, nothing overflows, and a lost reply never says to hand over | UI tests, browser                        |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md). `bun run --cwd apps/backend test:e2e deliveries`, `bun run --cwd apps/frontend test`.
- Migration: only adds tables, columns and enum values. It is tried on a copy of the trial shop's data first. Existing orders are for collection and keep their totals.
- When expected behavior changes, update the affected criterion and its check in the same review.
- Evidence for review, on 27 December 2026: D1 to D18 pass. Of the 703 backend end-to-end tests, 702 passed together. The other one, a race between a hold and a collection, ran out of its 30 seconds because the builds and the frontend tests ran beside it. It passed 4 times on its own, and the database counted no deadlock. The migration ran on a copy of the trial shop's data. In the browser, at 1440 and 390 px and in both languages: an order was taken in with a delivery, changed, paid, sent out with a courier by name, brought back, sent again with a colleague and delivered. An unpaid and a paid order for collection were switched to delivery. The lists, the overview, the report and the three papers showed them.
