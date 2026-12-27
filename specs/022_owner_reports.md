# Owner reports

Status: Approved on 27 December 2026. The project owner asked for more reports than the daily payments, and accepted the rules in [REPORT-01](../docs/PRD.md) and every recommended answer below  
Owner: Shop owner and product  
Context: Requirements: [REPORT-01, OWNER-01, LATE-01, SEC-01](../docs/PRD.md). Builds on [007 Corrections and cancellation](007_corrections_and_cancellation.md), [011 Owner overview](011_owner_overview.md), [013 Recovery](013_recovery_after_restore.md) and [015 Payment method and daily summary](015_payment_method_and_daily_summary.md). [023](023_promos.md) and [024](024_home_delivery.md) add discounts and fees to it.

Names of endpoints, fields and page texts below are **proposed**.

## Goal and scope

- User and job: The owner wants to know how the shop is doing, at the shop or elsewhere, without adding up days by hand or asking staff.
- Observable outcome: A page "Reports" that answers five questions about a day, a week, a month or chosen dates: money received, what customers brought, who still has to pay, whether promises were kept, and what to look into.
- In scope: One read-only endpoint and one page. The menu gets "Reports". "Computers" moves from the menu into the owner's account menu, because it is set up once and the menu would otherwise get too long.
- Out of scope: Downloads, work per employee, customers, busy hours, expenses, profit, and any change to the daily payments page.

## Data model

Nothing new is stored. Everything comes from tickets, lines, payments, corrections, cancellations and checks that are already kept.

| Field or state                      | Type and allowed values                         | Default, owner, and lifetime                                                                        |
| ----------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `period` in the address and request | `day`, `week`, `month` or `custom`              | `month`                                                                                             |
| `day`                               | A day on the shop's calendar inside the period  | Today at the shop. Not used for `custom`                                                            |
| `from`, `to`                        | Two days, at most 366 days apart, both included | Only for `custom`, and needed there                                                                 |
| `previous`                          | The days that the period is compared with       | The whole period before. For a period that isn't over, its first days, as many as have begun so far |

`GET /reports?membershipId=&period=&day=&from=&to=` returns the five answers with `takenAt`, `today`, `from`, `to` and `previous`.

What counts:

- **Money received**: payments and refunds on the day they were recorded, like the daily payments.
- **What customers brought**: tickets by their time of intake, without cancelled ones. The value is the ticket's current total. Services add up the current lines.
- **Unpaid**: every ticket now that has no payment and isn't cancelled, whatever the period. Its age counts from intake in days on the shop's calendar: up to 7, 8 to 30, or more than 30.
- **Promises**: tickets by their current promise, without cancelled ones. In time: ready at or before the promise. Late: ready after it, or not ready and past it. Open: not ready and not past it. Unknown: ready only because an owner's check after a restore said that it was handed over, or still waiting for such a check.
- **To look into**: cancellations, corrections, and transfer or QRIS payments without a photo, by the time they were recorded.

## Invariants

- Nobody but an owner of the shop sees a report, and only their own shop's. The report changes nothing.
- No customer name, phone number or address is in it. Reasons that staff wrote are only sent to a session at the shop.
- The days add up to the period. One day has the same totals as the daily payments. The services add up to the value of the orders.
- Every number of one report comes from the same moment.
- A day begins and ends at midnight on the shop's clock. A week begins on Monday.
- Money received and the value of orders are never added up or called profit.

## Edge cases and open decisions

| Starting condition or event                               | Expected behavior                                                                                                     | Decision owner if unresolved |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Taken in one month, paid in the next                      | The value is in the first month, the money in the second                                                              | Settled in REPORT-01         |
| Paid, then cancelled in a later month                     | The money stays in the month it came in, and is given back in the later one. The order leaves the value of its month  | Settled in REPORT-01         |
| 31 March, compared with February                          | With all of February, because it has no more days                                                                     | Settled here                 |
| The period before had nothing                             | No percentage, only "Nothing in the period before"                                                                    | Settled here                 |
| A period without anything, or in the future               | Zeros and "Nothing yet". The page doesn't offer a period after the current one                                        | Settled here                 |
| More than 366 days, `to` before `from`, or not a real day | 400. In the page, the form says what is wrong. An address with such a value opens the current month                   | Settled here                 |
| More than 100 unpaid, late or noted orders                | The totals count all of them. The list has the 100 oldest unpaid, the 100 latest or the 100 newest noted, and says so | Settled here                 |
| Records are missing after a restore                       | The same notice as on the daily payments                                                                              | Settled in OWNER-01          |
| Disconnected, or the refresh fails                        | The report stays, marked as possibly out of date                                                                      | Settled in OWNER-01          |
| A shop that isn't web-only                                | The same note as on the daily payments that phones may have more                                                      | Settled in spec 015          |

## Acceptance tests

Planned in `apps/backend/test/reports.e2e-spec.ts` and `apps/frontend/src/components/reports/reports.spec.tsx`.

| ID  | Given                                                                                          | When                                                                                    | Then                                                                                                               | Verification                |
| --- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| A1  | Orders over two months: one paid a month after intake, one cancelled after payment, one unpaid | The owner opens both months                                                             | Received, given back, value and services equal the numbers counted by hand                                         | `reports.e2e-spec.ts`       |
| A2  | Payments at 23:59:59.999 and at 00:00 in Jakarta and Jayapura                                  | The owner opens the month and both days                                                 | Each is on its own day. The days add up to the month, and each equals the daily payments                           | `reports.e2e-spec.ts`       |
| A3  | Orders ready at the promise, a millisecond later, not ready but past it, and not due           | The owner opens the period of the promises                                              | 1 in time, 2 late, 1 open. The late one that is ready counts how late it was                                       | `reports.e2e-spec.ts`       |
| A4  | An order whose promise was moved, a cancelled one, and one that a check found handed over      | The same                                                                                | The first counts as changed, the second not at all, the third as unknown                                           | `reports.e2e-spec.ts`       |
| A5  | Unpaid orders 7, 8, 30 and 31 days old, one of them ready                                      | The owner opens any period                                                              | Ages 1, 2 and 1. The ready one is counted apart. The list has the oldest first                                     | `reports.e2e-spec.ts`       |
| A6  | A cancellation, a correction and a QRIS payment without a photo by two people                  | The owner opens the period at the shop, then elsewhere                                  | Each is listed and counted for the right person. Only the first has the reasons                                    | `reports.e2e-spec.ts`       |
| A7  | The same                                                                                       | Counter staff, processing staff, an owner with only a password elsewhere, or nobody ask | 403, 403, 403 and 401. An owner of another shop sees only their own                                                | `reports.e2e-spec.ts`       |
| A8  | A clock at 31 March, at a Wednesday, and inside a chosen range                                 | The period is worked out                                                                | The comparison is all of February, Monday to Wednesday of the week before, and as many days right before the range | `resolve-period.spec.ts`    |
| A9  | `to` before `from`, 367 days, 30 February, or `custom` without days                            | They are requested                                                                      | 400                                                                                                                | `reports.e2e-spec.ts`       |
| A10 | The Reports page                                                                               | The owner goes from month to week, back one, and to chosen dates                        | The address changes each time, and there is no way past the current period                                         | `reports.spec.tsx`          |
| A11 | A report with money on some days                                                               | The owner points at a bar, reaches it by keyboard, or opens the table                   | The day, what was received and what was given back                                                                 | `reports.spec.tsx`, browser |
| A12 | A report on the page                                                                           | A refresh fails                                                                         | The report stays, with "This may be out of date"                                                                   | `reports.spec.tsx`          |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md). `bun run --cwd apps/backend test:e2e reports`, `bun run --cwd apps/frontend test reports`.
- Evidence for review, 27 December 2026: A1 to A9 pass in `reports.e2e-spec.ts` and `resolve-period.spec.ts`. A10 to A12 pass in `reports.spec.tsx`. The page was also opened with the trial shop's data at 1440 and 390 pixels wide: a month, a day and three months.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

The page never says "profit". Laundy doesn't know what the shop spends.
