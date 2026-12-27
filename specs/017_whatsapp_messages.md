# WhatsApp messages

Status: Approved on 26 December 2026. The project owner asked for WhatsApp messages through [GOWA](https://github.com/aldinokemal/go-whatsapp-web-multidevice), when an order is confirmed and when the laundry is ready to be collected. The other answers below are the recommended ones, under the standing agreement  
Owner: Shop owner for shop rules and texts, product and security for customer data (roles proposed in the [implementation plan](../docs/IMPLEMENTATION_PLAN.md))  
Context: Requirements: [IN-01, FLOW-01, EXC-01, SEC-01, REC-01](../docs/PRD.md). Records: [data model §4 and §5](../docs/DATA_MODEL.md). Builds on [001](001_ticket_intake.md), [002](002_service_progress.md), [006 Holds](006_holds.md), [013 Recovery](013_recovery_after_restore.md) and [016 Returning customers](016_returning_customers.md).

This replaces a statement of [PRD §2](../docs/PRD.md): "Do not send customer messages or add paid services as part of the pilot". Customer messages are now part of it. GOWA is free and runs on the shop's own server, so the part about paid services stands.

GOWA isn't made or approved by WhatsApp. Its own documentation says that WhatsApp may ban numbers that use it, for a time or for good. That is a risk of the approach, and the reason for several answers below: a separate number, only messages about someone's own order, only to customers who agreed, and one at a time.

On the same day the project owner also asked for a message after the customer has paid. Everything about `paid` below was added then.

Names of endpoints, fields, texts and limits below are **proposed**.

**Changed on 27 December 2026 by [spec 020](020_pay_now_or_on_collection.md):** a customer who pays at drop-off gets one message for the order and the payment. Every message says "(lunas)" or "(belum lunas)" after the total.

## Goal and scope

- User and job: Customers want to know that their order was taken in, and when they can come for it. Counter staff want to stop calling everyone.
- Observable outcome: A customer who agreed gets one message after intake, one when everything is ready, and one when they have paid. Staff see on the ticket whether each was sent, and which waiting tickets need a call instead.
- In scope: Examples of the three texts on the owner's page. The customer's choice at intake, the three messages, sending them again after a failure, their state on the ticket and in the list of tickets that wait for collection, and a page on which the owner connects the shop's number.
- Out of scope: Advertising, reminders, messages about lateness or cancelled orders, reading replies in Laundy, whether a message was read, changing the texts in the app, pictures, and pairing with a code instead of a QR code.

## Data model

| Field or state                             | Type and allowed values                           | Default, owner, and lifetime                                                                                                                    |
| ------------------------------------------ | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `ticket.whatsappUpdates`                   | Yes or no                                         | No. Counter staff set it at intake. Existing tickets have no                                                                                    |
| `shop.whatsappSince`                       | Time, or empty while the shop sends nothing       | Empty. The owner turns messages on and off                                                                                                      |
| `ticket_message`                           | At most one per ticket, kind and phone number     | Saved in the same transaction as what it is about, so neither exists without the other                                                          |
| `ticket_message.kind`                      | `received`, `ready`, `paid`                       | Fixed                                                                                                                                           |
| `ticket_message.phone`                     | Digits with country code, such as `6281234567890` | From the ticket's number at that moment                                                                                                         |
| `ticket_message.nextAttemptAt`, `attempts` | When to try next, and how often it was tried      | Moved before every attempt, so two servers never try together                                                                                   |
| `ticket_message.sendBefore`                | Time                                              | 6 hours after intake for `received`, 20 hours after it was ready for `ready`, 20 hours after the payment for `paid`. After that the news is old |
| `ticket_message.sentAt`                    | Time, or empty                                    | Set once, when GOWA says that WhatsApp took it                                                                                                  |
| `ticket_message.failure`                   | `not_on_whatsapp`, `refused`, or empty            | Set when trying again can't help                                                                                                                |
| The connection with WhatsApp               | A device in GOWA whose ID is the shop's ID        | GOWA keeps it in its own volume. Laundy asks for it and never stores it                                                                         |

`BACKEND_WHATSAPP_URL`, `BACKEND_WHATSAPP_USER` and `BACKEND_WHATSAPP_PASSWORD` say where GOWA is. Without them Laundy works as before, and the owner's page says that WhatsApp isn't set up on this server.

## Invariants

- A ticket never waits for WhatsApp. Intake and progress are saved the same way whether GOWA works or not.
- A customer gets each message at most once per number, also after a lost reply, a restart or a ticket that is reopened. Every attempt uses the same `Idempotency-Key`, for which GOWA sends only once.
- Nobody gets a message without `whatsappUpdates` on the ticket and messages turned on for the shop.
- "Ready to collect" is only sent while the laundry can be collected: everything is ready, nothing is on hold, and the ticket isn't collected, cancelled or waiting for a check after a recovery.
- "Paid" is only sent for a recorded payment, and says nothing about a handover. A hold doesn't stop it.
- A shop only sends from its own number, and only the owner connects or disconnects it.
- Phone numbers, names and texts never appear in logs. Texts say nothing about what is in the bag.

## Edge cases and open decisions

| Starting condition or event                             | Expected behavior                                                                                        | Decision owner if unresolved                               |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Which language                                          | Indonesian, because customers read them. The app was English then. See [022](022_app_language.md)        | Settled with the recommendation. The owner can change them |
| The customer's choice                                   | Off until staff ask. For a returning customer the form starts with the choice from the last order        | Settled with the recommendation                            |
| Staff tick it without a usable number                   | The form asks for a mobile number, and the server refuses it too                                         | Settled with the recommendation                            |
| Which numbers can get messages                          | `08…`, `8…`, `62…`, and any number that starts with `+`, with 10 to 15 digits                            | Settled with the recommendation                            |
| The number isn't on WhatsApp                            | Not tried again. The ticket says to call the customer                                                    | Settled with the recommendation                            |
| GOWA is off, disconnected from WhatsApp or asks to wait | Tried again, first after 30 seconds and later every 5 minutes, or when GOWA says so, until `sendBefore`  | Settled with the recommendation                            |
| Nothing worked until `sendBefore`                       | Not sent. The ticket and the list say so                                                                 | Settled with the recommendation                            |
| Everything is ready before `received` was sent          | Only `ready` is sent                                                                                     | Settled with the recommendation                            |
| A service is reopened before `ready` was sent           | It isn't sent. It is when everything is ready again                                                      | Settled with the recommendation                            |
| A service is reopened after `ready` was sent            | No second message. The ticket tells staff to call the customer                                           | Settled with the recommendation                            |
| The ticket is on hold when it gets ready                | It is sent once the last hold is settled                                                                 | Settled with the recommendation                            |
| The customer pays when they bring the laundry           | They get `received` and `paid`, in that order unless the first has to be tried again                     | Settled with the recommendation                            |
| The customer pays and collects right away               | `paid` is still sent, because it stays true                                                              | Settled with the recommendation                            |
| An owner's check after a recovery records a payment     | No `paid`. The customer paid earlier, and may have been told then                                        | Settled with the recommendation                            |
| `paid` couldn't be sent                                 | The ticket says so, but nobody has to call. Staff can give a [nota](018_nota.md)                         | Settled with the recommendation                            |
| The owner corrects the phone number                     | The new number gets the message that fits now, once                                                      | Settled with the recommendation                            |
| The records come back from a backup                     | Nothing is sent for open tickets until an owner has checked them. GOWA still knows what it sent for them | Settled with the recommendation                            |
| The owner turns messages off                            | Nothing more is sent, and GOWA disconnects the number and deletes its chats                              | Settled with the recommendation                            |
| A customer replies                                      | The reply is on the phone with the shop's number, like any other chat                                    | Settled with the recommendation                            |
| Which number the shop uses                              | A separate one, because WhatsApp could ban it                                                            | Shop owner. Recommended: not the number customers know     |
| How long GOWA keeps chats                               | Until the number is disconnected. It needs them to recognise a repeated message                          | Open for the shop owner                                    |

## Acceptance tests

GOWA is replaced by a small server that records what it gets, except where a test says "real GOWA". No test sends a real message.

| ID  | Given                                                        | When                                                 | Then                                                                                                              | Verification                                                         |
| --- | ------------------------------------------------------------ | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| A1  | Messages are on                                              | Staff save a ticket for `0812 3456 7890` that agreed | One message to `6281234567890` from the shop's device, with name, reference, total and promise in the shop's time | `apps/backend/test/whatsapp-messages.e2e-spec.ts`                    |
| A2  | The same, but the customer didn't agree, or messages are off | Staff save the ticket                                | No message                                                                                                        | Same file                                                            |
| A3  | A ticket of A1 with two services                             | The last one is finished                             | One "ready" message, which also says whether it is paid                                                           | Same file                                                            |
| A4  | GOWA sent the message but its reply got lost                 | Laundy tries again                                   | The same `Idempotency-Key`, and then "sent"                                                                       | Same file                                                            |
| A5  | GOWA is off                                                  | Staff save a ticket                                  | Saved at once. The message is sent after GOWA is back                                                             | Same file                                                            |
| A6  | GOWA stays off past `sendBefore`                             | It comes back                                        | Nothing is sent. Ticket and list say that the customer wasn't told                                                | Same file                                                            |
| A7  | A number that isn't on WhatsApp                              | Laundy tries                                         | One attempt, and the ticket says why                                                                              | Same file                                                            |
| A8  | GOWA answers 429 with `retry_after` 120                      | Laundy looks for work                                | No attempt before two minutes have passed                                                                         | Same file                                                            |
| A9  | A ready ticket with an unsent message                        | It is reopened, held, collected or cancelled first   | Nothing is sent                                                                                                   | Same file                                                            |
| A10 | A held ticket that is ready                                  | The owner settles the hold                           | One "ready" message                                                                                               | Same file                                                            |
| A11 | "Ready" was sent                                             | A service is reopened and finished again             | No second message                                                                                                 | Same file                                                            |
| A12 | A message went to a wrong number                             | The owner corrects it                                | One message to the new number                                                                                     | Same file                                                            |
| A13 | One waiting message                                          | Two servers look for work at the same moment         | One attempt                                                                                                       | Same file                                                            |
| A14 | The same request to save arrives twice                       | Laundy looks for work                                | One message                                                                                                       | Same file                                                            |
| A15 | A waiting message                                            | The records are restored from a backup               | Nothing is sent for the unchecked ticket                                                                          | Same file                                                            |
| A16 | Agreed, with no number or `021`                              | The request is sent to the server                    | 400, and no ticket                                                                                                | Same file                                                            |
| A17 | An owner                                                     | They connect, scan, turn on and turn off             | A QR code, then the number, then on, then off with the device deleted                                             | `apps/backend/test/whatsapp-connection.e2e-spec.ts`                  |
| A18 | Counter staff, processing staff, another shop's owner        | They do the same                                     | 403 for staff. The other owner only reaches their own shop's device                                               | Same file                                                            |
| A19 | GOWA is off, or not set up                                   | The owner opens the page                             | The page says which of the two, and nothing else breaks                                                           | Same file, `apps/frontend/src/components/whatsapp/whatsapp.spec.tsx` |
| A20 | The form for a new ticket                                    | Staff tick the box without a number                  | The error is at the number, and nothing is saved                                                                  | `apps/frontend/src/components/tickets/customer-fields.spec.tsx`      |
| A21 | A returning customer who agreed last time                    | Staff choose them                                    | The box is ticked                                                                                                 | Same file                                                            |
| A22 | Messages that were sent, wait and failed                     | Staff open the ticket                                | Each says so in words, and a failed one says to call                                                              | `apps/frontend/src/components/tickets/ticket-messages.spec.tsx`      |
| A26 | A customer who agreed                                        | Staff record the payment                             | One "paid" message with the amount and the reference                                                              | `apps/backend/test/whatsapp-messages.e2e-spec.ts`                    |
| A27 | An unsent "paid" message                                     | The ticket is put on hold, or collected              | It is still sent                                                                                                  | Same file                                                            |
| A28 | The same payment request arrives twice                       | Laundy looks for work                                | One message                                                                                                       | Same file                                                            |
| A29 | An unchecked ticket after a recovery                         | The owner records that it was paid since             | No "paid" message                                                                                                 | Same file                                                            |
| A30 | A "paid" message that failed                                 | Staff open the ticket                                | It says why, without asking for a call                                                                            | `apps/frontend/src/components/tickets/ticket-messages.spec.tsx`      |
| A23 | The dev database's 13 tickets                                | The migration runs                                   | They are unchanged and get no messages                                                                            | Manual, on a copy                                                    |
| A24 | Real GOWA with the settings from the compose file            | The owner presses "Connect"                          | A QR code from WhatsApp. Without the password, GOWA answers 401, also for the QR picture                          | Manual                                                               |
| A25 | A real phone and a real customer number                      | A ticket is saved                                    | The message arrives                                                                                               | Needs the owner, who has to scan the code                            |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md).
- Evidence for review, 26 December 2026: A1 to A22 **pass**, as part of 578 backend end-to-end tests and 646 frontend tests. Eleven rules of the server and fourteen of the pages were broken on purpose, and a test failed every time.
- A23 **passes**: the 13 tickets had the same checksum before and after. A backup with messages was restored, and every record was the same.
- A24 **passes** with GOWA v10.9.0: a code of 512 by 512 pixels appeared, and GOWA answered 401 without the password, also for the code. GOWA doesn't start without a password. Nobody scanned the code.
- The whole way from connecting to "Call the customer" was tried in Chromium at 390 and 1440 px, with a stand-in for GOWA.
- A25 is **not run**. No real message has been sent, so nobody has seen yet how one looks on a phone, or how WhatsApp treats the number.
- Evidence for the message about a payment, 27 December 2026: A26 to A30 **pass**, as part of 581 backend end-to-end tests and the frontend tests. Seven of its rules were broken on purpose, and a test failed every time.
- Its migration ran on a copy of the development database first. Every ticket, service line, payment and handover was the same afterwards.
- With the stand-in for GOWA, a customer who agreed got one message about the order and one about the payment. A customer who didn't agree got none.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

- The official WhatsApp Business Platform has no such ban risk, but costs money per message and needs approval of every text. Only the module that talks to GOWA would change.
- GOWA's volume holds the shop's WhatsApp session and its chats. Whoever has it can read and send messages as the shop. It isn't part of Laundy's backups: after a loss, the owner scans a new code.
