# Promos

Status: Approved on 27 December 2026. The project owner asked for a promo and discount feature, and accepted the rules in [PROMO-01](../docs/PRD.md) and every recommended answer below  
Owner: Shop owner and product  
Context: Requirements: [PROMO-01, RATE-01, EXC-01, REPORT-01](../docs/PRD.md). Builds on [007 Corrections and cancellation](007_corrections_and_cancellation.md) and [023 Owner reports](023_owner_reports.md). [025](025_home_delivery.md) adds a fee to the same total.

Names of endpoints, fields and page texts below are **proposed**.

## Goal and scope

- User and job: The owner wants to give discounts that attract customers, without staff deciding on them. Counter staff want the right total without a calculator.
- Observable outcome: The owner creates a promo on the page "Prices". Counter staff choose it at intake, and see the discount and the new total before they save. The order, the nota and the reports show the discount.
- In scope: Creating and ending promos, choosing one at intake, the discount in a correction, the order page, the nota, and the reports.
- Out of scope: Voucher codes, points, membership prices, promos for certain customers, more than one promo on an order, and giving a promo after intake.

## Data model

| Field or state                             | Type and allowed values                                 | Default, owner, and lifetime                                                                      |
| ------------------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `promo.name`                               | Text, 1 to 60 characters                                | Never changes. No other promo that hasn't ended has it, whatever the capitals                     |
| `promo.percent` or `promo.amountIdr`       | Whole percent 1 to 100, or whole rupiah 1 to 10,000,000 | Exactly one of them. Never changes                                                                |
| `promo_service`                            | Services of the shop                                    | None means the whole order. Never changes                                                         |
| `promo.minimumIdr`                         | Whole rupiah, or null                                   | For the services that the promo applies to, before the discount. Never changes                    |
| `promo.firstDay`, `promo.lastDay`          | Days on the shop's calendar, both included, or null     | Never change                                                                                      |
| `promo.endedAt` and who ended it           | A time, or null                                         | Set once. An ended promo never starts again                                                       |
| `ticket.promoId`, `ticket.discountIdr`     | The promo that was chosen, and what it takes off now    | Null and 0 without a promo. The promo stays at a discount of 0 if a correction makes it too small |
| `correction.discountIdrBefore` and `After` | Whole rupiah                                            | 0 for corrections from before promos                                                              |

A promo is only ever ended, never edited. That is how an order keeps the name and terms from its intake. To change one, the owner ends it and creates another.

- `GET /promos` returns the shop's promos to an owner: those that haven't ended, and the 50 that ended last. `POST /promos` creates one, once per `actionId`. `POST /promos/:id/end` ends one, and answers the same if it had already ended.
- `GET /rates/current` also returns the promos that are valid today, for counter staff at the shop.
- `POST /tickets` takes an optional `promoId`, and never an amount.

The discount, in this order:

1. Add the amounts of the lines that the promo applies to, each already rounded.
2. Below the minimum, or without any such line, there is no discount.
3. Take the percentage of that sum, rounded once to the nearest rupiah with halves up, or the fixed amount but never more than the sum.
4. If the services minus the discount would be Rp0 or less, there is no discount.

At intake, "no discount" means that the promo is refused. In a correction it means that the discount becomes 0.

## Invariants

- The total is the services minus the discount, and above Rp0. The database refuses a discount below 0, or one without a promo.
- Every discount goes back to a promo of the same shop that was valid on the day of intake.
- Nothing about a saved order changes when a promo ends, or when prices change.
- Intake and ending a promo lock the shop, so an order is saved either before the end or not with that promo.
- Only an owner of the shop creates or ends its promos, at the shop or elsewhere. Only counter staff at the shop give them, and only at intake.

## Edge cases and open decisions

| Starting condition or event                                          | Expected behavior                                                                                                                        | Decision owner if unresolved |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| The promo ends, or its last day passes, while staff fill in an order | 409 `PROMO_NOT_VALID`. The page says so, loads the promos again and shows the total without it. Nothing is saved until staff press again | Settled here                 |
| Rp10,000 off a service that costs Rp8,000 on this order              | Rp8,000 off, as long as other services remain                                                                                            | Settled here                 |
| A promo doesn't fit the order yet                                    | Staff see it with the reason, such as "From Rp50,000", but can't choose it                                                               | Settled here                 |
| A chosen promo stops fitting because staff change the order          | It stays chosen with the reason and a discount of 0, and comes back when it fits again. Until then the page refuses to save              | Settled here                 |
| A correction to below the minimum, then back above it                | Discount 0, then the discount again with the terms from intake                                                                           | Settled here                 |
| A correction changes only the name                                   | The discount stays                                                                                                                       | Settled here                 |
| A service of a promo is no longer offered                            | The promo goes on for its other services. Without any left, it can't be chosen                                                           | Settled here                 |
| More than 50 promos that haven't ended                               | 400. The owner ends one first                                                                                                            | Settled here                 |
| `lastDay` before today or before `firstDay`                          | 400, and the form says so                                                                                                                | Settled here                 |
| A paid order with a discount is cancelled                            | What was paid goes back, so the total after the discount                                                                                 | Settled in spec 020          |
| The answer to creating a promo is lost                               | The page asks to try again, and the same `actionId` never makes a second one                                                             | Settled in WEB-02            |

## Reports

- "What customers brought" gets the discounts apart: their number, their sum, and each promo with its orders and cost. The services minus the discounts are the value of the orders.
- "To look into" gets a discount for each order that has one, by the person who took it in.

## Acceptance tests

| ID  | Given                                                                                        | When                                                                | Then                                                                                                | Verification                            |
| --- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------- |
| A1  | The Rp54,000 order and "Promo Januari" of 10%                                                | It is saved with the promo and paid                                 | Discount Rp5,400, total and payment Rp48,600                                                        | `promos.e2e-spec.ts`                    |
| A2  | The order of A1                                                                              | The owner ends the promo and changes a price                        | The order still has the name, the terms, Rp5,400 and Rp48,600                                       | `promos.e2e-spec.ts`                    |
| A3  | A promo that ended, is over, hasn't begun, or is of another shop, and a made-up one          | Each is sent with an order                                          | 409 for each, and no order                                                                          | `promos.e2e-spec.ts`                    |
| A4  | A second promo, or a discount amount                                                         | It is sent with an order                                            | 400 and no order for the promos. The amount changes nothing                                         | `promos.e2e-spec.ts`                    |
| A5  | Percentages with halves, a minimum on the rupiah, chosen services, and amounts above the sum | The discount is worked out                                          | As in the four steps above, also in the page's preview                                              | `quote-ticket.spec.ts`, `promo.spec.ts` |
| A6  | A promo from today until today in Jakarta and Jayapura                                       | Orders come in at 23:59:59.999 and at 00:00                         | Only orders of that day at the shop get it                                                          | `create-ticket.service.spec.ts`         |
| A7  | An order with a promo that has a minimum                                                     | The owner corrects the weight to below it, and back                 | Discount 0 and then again as before. Both totals and discounts are in the history                   | `promos.e2e-spec.ts`                    |
| A8  | An owner, an owner of another shop, counter and processing staff                             | Each lists, creates and ends promos                                 | Only the owner can, and only at their shop                                                          | `promos.e2e-spec.ts`                    |
| A9  | A promo that is created twice with one `actionId`, or with a name that is in use             | It is sent                                                          | One promo. 400 for the name                                                                         | `promos.e2e-spec.ts`                    |
| A10 | An order and the end of its promo at the same moment                                         | Both are sent                                                       | The order has the promo and came first, or is refused                                               | `promos.e2e-spec.ts`                    |
| A11 | Orders with two promos, one of them cancelled                                                | The owner opens the report                                          | The discounts are apart, for each promo and staff member, and services minus discounts is the value | `reports.e2e-spec.ts`                   |
| A12 | The page for a new order with three promos                                                   | Staff choose one, change the order, or the promo ends before saving | The preview equals what is saved, the reasons show, and nothing is saved without a new press        | `intake-promo.spec.tsx`, browser        |
| A13 | The page "Prices"                                                                            | The owner creates a promo, makes each mistake, and ends one         | The list shows it, the errors are beside the fields, and ending asks for confirmation               | `promos.spec.tsx`, browser              |
| A14 | An order with a discount                                                                     | Its page and nota are opened                                        | The services, the discount with its name, and the total                                             | `nota.spec.tsx`, browser                |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md). `bun run --cwd apps/backend test:e2e promos`, `bun run --cwd apps/frontend test promo`.
- Migration: only adds tables and columns. It is tried on a copy of the trial shop's data first.
- Evidence for review, on 27 December 2026: A1 to A14 pass. All 660 backend end-to-end tests pass, and the migration ran on a copy of the trial shop's data. In the browser, at 1440 and 390 px: a promo was created with each mistake first, chosen on an order, and ended while it was chosen on another. The order, its nota and the report showed Rp54,000 minus Rp5,400.
- When expected behavior changes, update the affected criterion and its check in the same review.
