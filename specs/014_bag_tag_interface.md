# Bag tag interface

Status: Approved on 26 December 2026. The user approved the finished design and asked to build it with the example promise times  
Owner: Shop owner for the promise times and wording, product for the layout  
Context: The approved design is `laundy-ui.figcraft`, pages "Desktop journeys" (12 journeys), "Phone screens" (2 journeys) and "Components". It covers every page of stage 1. Requirements: [WEB-01, FLOW-01, LATE-01, PAY-01, IN-01](../docs/PRD.md). Builds on specs 001 to 013. The colours, shapes, fonts and logo were replaced by [021 Butter soap look](021_butter_soap_look.md) on 27 December 2026. Replaces "Payment status on the lists" under `Out of scope` in [003 Ticket lists and search](003_ticket_lists_and_search.md).

Names of endpoints and fields below are **proposed**.

## Goal and scope

- User and job: Staff at a busy counter need to see at once whether an order can go home, and what to do next. Owners need to see what is late without reading every order.
- Observable outcome: An open ticket answers "Ready?", "Paid?" and "Hand over?" at the top and names one next step. Lists show the amount, whether it is paid, and how late an order is. The list stays beside the open ticket on a wide screen.
- In scope:
  - The look of the design: the yellow bag tag, petrol header, colours, sizes and the logo.
  - The amount, a paid mark and a count for each tab in the ticket lists.
  - Quick choices for the promise, at intake and in a correction, and dates with the day first.
  - One search field in the header for a number, a name or a phone number.
  - Two-step sign-in and sign-out under the owner's name.
  - The same pages on a phone or in a narrow window.
- Out of scope:
  - Rules for payment, pickup, holds, corrections, access and sessions. They stay as they are.
  - Another language, which [022](022_app_language.md) added later. Choosing the promise times in the app. Printing tags.

## Data model

| Field or state                        | Type and allowed values                                                          | Default, owner, and lifetime                                                             |
| ------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `totalIdr` in a list or search result | Whole rupiah                                                                     | Read from the ticket. Never in the owner's overview                                      |
| `isPaid` in a list or search result   | Boolean                                                                          | Whether the ticket has a payment. Never in the owner's overview                          |
| `GET /tickets/counts?membershipId=`   | `{ unfinished, overdue, "awaiting-collection", unchecked }`, each a whole number | Counted at one moment, with the same rules as the lists. Same access as `GET /tickets`   |
| `staffName` in `GET /shop-session`    | Text                                                                             | The signed-in person's own name                                                          |
| Promise times                         | Today 20:00, tomorrow 12:00 and 17:00, in two days 17:00                         | One list in `apps/frontend/src/components/tickets/promise-times.ts`, on the shop's clock |
| Search text                           | Text                                                                             | Only in the page's memory. Gone after a reload, a sign-out or when someone else signs in |

Storage is unaffected. There is no migration.

## Invariants

- The amount and the paid mark are only for people who could already open the ticket: anyone with a role, in a session at the shop.
- An owner elsewhere still gets no names, phone numbers, amounts or payments.
- A search text never appears in the address, the browser's history or storage.
- Every state is written in words. No colour or picture carries a meaning alone.
- While a payment, collection, hold, correction or check may or may not have been saved, no answer says "Yes" to handing over, and the warning stays in view.
- Everything on a page works with the keyboard, and closing a form never loses the place on the page.

## Edge cases and open decisions

| Starting condition or event                         | Expected behavior                                                                                        | Decision owner if unresolved                            |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| A promise time has passed for today                 | That choice isn't offered                                                                                | Settled here                                            |
| Nobody chose a promise                              | Nothing is chosen in advance. Saving says "Enter a date and time"                                        | Settled: a promise is made to a customer, not a default |
| The third choice would be tomorrow again            | It is always two days from today, named by its weekday                                                   | Settled by the example "Monday 17:00"                   |
| The chosen time passes while the form is open       | Saving says "Choose a time later than now", as before                                                    | Settled in 001                                          |
| A correction                                        | "Keep" with the current promise is chosen, so nothing changes by itself                                  | Settled by the design                                   |
| An order isn't ready, but the customer pays already | "Record payment" stands beside the next step                                                             | Settled here, because payment was possible before       |
| The counts can't be loaded                          | The tabs show no numbers. The open list still shows its own                                              | Settled here                                            |
| A finished order leaves the open list               | The ticket stays open. The list doesn't change to another tab, because processing staff work through it  | Settled here. The design shows the other tab            |
| The browser's clock is wrong                        | The server still decides what is overdue. Only the "2 h 52 min late" can be off, and then it says "Late" | Settled here                                            |

## Acceptance tests

| ID  | Given                                                                | When                                       | Then                                                                                                        | Verification                                                  |
| --- | -------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| A1  | A ready, unpaid ticket                                               | It is paid                                 | List and search give the same total, and `isPaid` changes from false to true                                | `apps/backend/test/ticket-lists.e2e-spec.ts`                  |
| A2  | Late, unfinished, ready and collected tickets                        | The counts are read                        | Each equals the total of its list, and the collected one is in none                                         | Same file                                                     |
| A3  | Another shop, another person, an owner elsewhere, an expired session | They ask for the counts                    | Zero for the other shop, `409 SESSION_CHANGED`, `403` and `401`                                             | Same file                                                     |
| A4  | An owner elsewhere                                                   | The overview is read                       | No name, phone number, amount or payment is in it                                                           | `apps/backend/test/overview.e2e-spec.ts` A3, unchanged        |
| A5  | A ticket in each state                                               | It is opened                               | The three answers and the next step fit the state, also while an outcome is unknown                         | `apps/frontend/src/components/tickets/ticket-answers.spec.ts` |
| A6  | An empty intake form at 26 December, 14:00                           | "Tomorrow 17:00" is chosen and saved       | The promise is 27 December 2026, 17:00 on the shop's clock                                                  | `apps/frontend/src/components/tickets/intake.spec.tsx`        |
| A7  | It is 20:30                                                          | The promise choices are shown              | "Today 20:00" isn't among them                                                                              | `apps/frontend/src/components/tickets/promise-times.spec.ts`  |
| A8  | An open list                                                         | A name is searched, and a result is opened | The results stay beside the ticket, and the address has only the ticket's number and the list to go back to | `apps/frontend/src/components/tickets/ticket-list.spec.tsx`   |
| A9  | An owner                                                             | The name in the header is pressed          | "Two-step sign-in" and "Sign out" appear, and Escape closes them                                            | `apps/frontend/src/components/shop/shop-layout.spec.tsx`      |
| A10 | The running app with trial data                                      | Intake, work, payment and pickup are done  | Every step works in a real browser at 1440 and 390 pixels wide, and looks like the design                   | Manual, with pictures                                         |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md).
- Evidence for review, 26 December 2026:
  - A1 to A9: pass. All 504 backend end-to-end tests, 51 backend unit tests and 556 frontend tests pass.
  - A10: pass, on a copy of the trial data, at 1440 and 390 pixels wide, and compared with the design screen by screen. Also opened at 320, 768, 1024 and 1280 pixels. With replies lost on purpose, one intake, one payment, one collection and one correction each counted exactly once. Setting up two-step sign-in on a new phone and shops with a designated phone were only checked by the automated tests.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

Colours, sizes and the shape of the tag are in `apps/frontend/src/styles/globals.css` and `apps/frontend/src/components/brand`.
