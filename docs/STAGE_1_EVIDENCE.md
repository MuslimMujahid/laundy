# Laundy | Stage 1 evidence

**26 December 2026 · One connected computer, synthetic data only**

This records where stage 1 of the [implementation plan](IMPLEMENTATION_PLAN.md) stands. R1 to R5 and W1 to W3 pass. That is enough to end the stage, not to use Laundy in a real shop: parts of the common checks G1 to G4 and several decisions are still open below.

**How it was checked.** Automated tests on Linux with PostgreSQL 18, and one complete journey in Chromium on Linux (WSL2) with production builds of both apps. The journey used a new shop with the owner Rina, Budi with the counter and processing roles, and Siti with only processing. No phone was involved. Everything was run by the coding agent. Nobody from a shop has tried it.

## Stage checks

| Check                                | Verdict | Automated evidence, in `apps/backend/test` unless noted                                                            | In the browser journey                                                                                                                                                                                   |
| ------------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1 · IN-01, RATE-01                  | Passed  | `tickets`, `ticket-lists`, `ticket-corrections`                                                                    | Rp54,000 for the example. A search finds an order by name                                                                                                                                                |
| R2 · RATE-01                         | Passed  | `tickets`, `rates`, `quote-ticket.spec.ts`                                                                         | After the price rose to Rp8,000, the first order stayed Rp54,000 and the next one was Rp57,000                                                                                                           |
| R3 · FLOW-01, LATE-01                | Passed  | `ticket-progress`, `ticket-lists`                                                                                  | Bed cover left unfinished, then ready. Overdue only after its promise                                                                                                                                    |
| R4 · PAY-01, OUT-01                  | Passed  | `ticket-payment`, `ticket-collection`. [Spec 005](../specs/005_collection.md) has the restart of the API           | Paid before the last service was finished. One payment and one collection in the database                                                                                                                |
| R5 · EXC-01                          | Passed  | `ticket-corrections`, `ticket-holds`                                                                               | Corrected and cancelled at the shop. Refused from home, and for a paid order. Holds were last tried in a browser for [spec 006](../specs/006_holds.md)                                                   |
| W1 · WEB-01, OWNER-01, SEC-01        | Passed  | `staff`, `rates`, `overview`, `sessions`                                                                           | Owner set up the shop and signed out. Back showed nothing. Direct requests by Siti and from home got `403`                                                                                               |
| W2 · WEB-02, AUTH-02, PAY-01, OUT-01 | Passed  | The payment, collection and race tests, and the page tests beside `ticket-payment.tsx` and `ticket-collection.tsx` | Offline save sent nothing, also after reconnecting. Lost replies on intake, payment and collection each had one effect, also after signing in again. Two payments with their own IDs got `200` and `409` |
| W3 · OWNER-01, LATE-01               | Passed  | `overview`, and `overview.spec.tsx` in the frontend with the 13:50 snapshot                                        | The overview named the same late order as the shop's list, and was marked as possibly out of date when offline                                                                                           |

**Fixtures.** The inputs and expected decisions are in the backend tests, `shop-fixtures.ts` and `service-fixtures.ts`. Stage 2 has to repeat them in Dart, which can't read TypeScript. Moving them to a form that both can read is work for the start of stage 2.

## Who may do what

From the access checks in the backend. Every row is refused to people of another shop, to expired or ended sessions, and to people whose access has ended.

|                                                                    | Counter at the shop | Processing at the shop | Owner at the shop | Owner elsewhere, with a code |
| ------------------------------------------------------------------ | ------------------- | ---------------------- | ----------------- | ---------------------------- |
| Take in an order, record a payment, confirm a pickup               | Yes                 | No                     | No                | No                           |
| Start, finish and reopen a service                                 | No                  | Yes                    | No                | No                           |
| Look at orders, lists and search                                   | Yes                 | Yes                    | Yes               | No                           |
| Put on hold                                                        | Yes                 | No                     | Yes               | No                           |
| Cancel an order                                                    | Yes, not on hold    | No                     | Yes               | No                           |
| Settle a hold, correct, check after a restore                      | No                  | No                     | Yes               | No                           |
| Overview without customers' names                                  | No                  | No                     | Yes               | Yes                          |
| Prices, staff and computers                                        | No                  | No                     | Yes               | Yes                          |
| Make or change an owner, make an owner's link, register a computer | No                  | No                     | Only with a code  | Yes                          |

The row about cancelling changed on 27 December 2026 with [spec 020](../specs/020_pay_now_or_on_collection.md). The journey above ran before that.

One person can have several roles. Payments, pickups, holds, corrections, cancellations and checks are refused in every shop that uses phones, until stage 2.

## Common checks

| Check                  | Passed for a web shop                                                                                                                                                                                                               | Unverified                                                                                                                                                                               |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1 · SEC-01            | Two providers can't see or change each other's records. Second factor elsewhere, session expiry, sign-out, Back, encrypted backups. Password tokens and passwords weren't in any log                                                | HTTPS with a real domain. A real authenticator app on a phone. Peer identity and phone storage wait for stage 2                                                                          |
| G2 · REC-01            | Encrypted backup, restore into a new database with every record compared, uncertain pickups blocked, no grant restored. Restore and recovery of a small shop took 7 seconds, see [spec 013](../specs/013_recovery_after_restore.md) | A real schedule, storage at another provider, a restore on another computer, and a database of real size. Nobody has approved limits for loss and downtime. Phone work waits for stage 2 |
| G3 · USE-01            | Intake, payment, pickup and the check after a restore with only the keyboard and visible focus. Input is kept after a failure                                                                                                       | Staff explaining the states and choosing the next step. A screen reader. Windows, macOS and any browser other than Chromium                                                              |
| G4 · OWNER-01, LATE-01 | The overview agrees with the shop's lists after every step of an order, in automated tests                                                                                                                                          | Five comparisons with independent records in a real shop. Current number of calls to the shop, volume and peak load                                                                      |

Stage 0B, the Wi-Fi trial with two Android phones, hasn't started. It blocks stage 2, not this one.

## Decisions before real use

From [PRD §11](PRD.md) and the implementation plan. None of these can be settled by building more.

- **Operations and owner:** hosting and its monthly ceiling, who makes and checks the backups, how often, how much loss and downtime is acceptable, how long records are kept, who maintains Laundy, and a pilot date.
- **Shop owner:** confirm the answers taken as recommended so far, on corrected weight, promise changes, proof for a lost ticket and settling a dispute. Confirm labels on the bags, shifts and the time zone.
- **Product and security:** which computers and browsers are supported.
