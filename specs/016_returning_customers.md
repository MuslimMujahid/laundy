# Returning customers

Status: Approved on 26 December 2026. The project owner asked not to have to ask customers for their details with every order. The answers below are the recommended ones, under the standing agreement  
Owner: Shop owner for shop rules, product and security for who may see customer details (roles proposed in the [implementation plan](../docs/IMPLEMENTATION_PLAN.md))  
Context: Requirements: [IN-01, SEC-01](../docs/PRD.md). Records: [data model §4](../docs/DATA_MODEL.md). Builds on [001 Online ticket intake](001_ticket_intake.md) and the phone rules of [002 Service progress](002_service_progress.md). [017 WhatsApp messages](017_whatsapp_messages.md) adds the customer's choice about messages.

Laundy already keeps the name and phone number on every ticket, but the form for a new ticket starts empty. Staff ask a customer who comes every week for the same details every week.

Earlier tickets are the record of a customer. There is no separate list of customers to register, correct or clean up, so [IN-01](../docs/PRD.md) stays as it is: "Customer registration is unnecessary".

Names of endpoints, fields, texts and limits below are **proposed**.

## Goal and scope

- User and job: Counter staff take in an order from someone who has been here before.
- Observable outcome: After two letters of the name, or four digits of the phone number, the form lists matching customers with their number and last visit. Choosing one fills in the name and, if there is one, the number.
- In scope: The lookup, the list under both fields, using it with the keyboard, and saving a ticket as before when the lookup doesn't work.
- Out of scope: A page about a customer, addresses, notes, discounts, merging customers, an order history per customer, and customer accounts.

## Data model

| Field or state           | Type and allowed values                                                               | Default, owner, and lifetime                                                 |
| ------------------------ | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Known customer           | A name, the phone number if there is one, and the time of the last order              | Read from the shop's tickets whenever staff search. Not stored a second time |
| Which are the same       | Same digits (`0812…` = `+62 812…`), or no number, and same name, ignoring letter case | The newest ticket decides how the name and the number are written            |
| `POST /customers/search` | `{ membershipId, query }`, 2 to 100 characters, gives at most 5 customers             | A `POST`, so that customer details never end up in an address or a log       |

Storage is unaffected: no migration, and existing tickets count from the first day.

## Invariants

- Only counter staff at the shop can look customers up, and only those of their own shop.
- A ticket keeps its own name and number. Choosing a customer copies them, and later changes to one ticket never change another.
- Two customers with the same name and different numbers stay two customers.
- The lookup never stops a ticket. Without it, staff type the details as before.
- Nothing is chosen by itself. What staff typed stays unless they choose a customer.

## Edge cases and open decisions

| Starting condition or event                                          | Expected behavior                                                                                                                  | Decision owner if unresolved                                                                       |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| A customer without a phone number                                    | Is suggested with "No phone number" and the last visit                                                                             | Settled by the project owner on 26 December 2026. Until then nobody without a number was suggested |
| The same name with and without a number                              | Both are suggested. They may be two people, and the last visit helps to tell                                                       | Settled with the recommendation                                                                    |
| A customer without a number is chosen while the number field has one | A number that staff typed stays, because the customer may have given it now. One that came from another chosen customer is removed | Settled with the recommendation                                                                    |
| A family shares one number                                           | Every name with that number is suggested on its own                                                                                | Settled with the recommendation                                                                    |
| A customer has a new number                                          | Staff choose the customer and change the number, or type both. From then on, both are suggested, the newest first                  | Settled with the recommendation                                                                    |
| The owner corrects the name or number on a ticket                    | The corrected one is suggested instead                                                                                             | Settled with the recommendation                                                                    |
| Cancelled tickets                                                    | Count as well, because the customer is the same                                                                                    | Settled with the recommendation                                                                    |
| `%` or `_` in what staff type                                        | Is ordinary text                                                                                                                   | Settled with the recommendation                                                                    |
| The lookup fails or takes long                                       | The form says that earlier customers can't be looked up, and works as before                                                       | Settled with the recommendation                                                                    |
| How long customer details are kept                                   | As long as the tickets. A limit needs a decision for all of them together                                                          | Open for the shop owner, [PRD §11](../docs/PRD.md)                                                 |

## Acceptance tests

| ID  | Given                                                                                     | When                                                      | Then                                                                                         | Verification                                                    |
| --- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| A1  | Two tickets for Ayu with `0812 3456 7890` and `+62 812-3456-7890`                         | Staff search `ay`                                         | One customer, written as on the newest ticket, with the time of that order                   | `apps/backend/test/customers.e2e-spec.ts`                       |
| A2  | Two customers called Budi with different numbers, and two orders for a Budi without one   | Staff search `budi`                                       | The three, the last visitor first                                                            | Same file                                                       |
| A3  | The customer of A1                                                                        | Staff search `3456` and `+62812`                          | Both find Ayu                                                                                | Same file                                                       |
| A4  | Six customers called Dewi                                                                 | Staff search `dewi`                                       | The five most recent                                                                         | Same file                                                       |
| A5  | A customer of another shop                                                                | Staff search that name                                    | Nobody                                                                                       | Same file                                                       |
| A6  | Processing staff, an owner without the counter role, an owner elsewhere, nobody signed in | They search                                               | Refused with 403, or 401 without a session                                                   | Same file                                                       |
| A7  | A page of a colleague who has signed out                                                  | It searches                                               | 409 `SESSION_CHANGED`                                                                        | Same file                                                       |
| A8  | A name with `%`                                                                           | Staff search `%%`                                         | Nobody                                                                                       | Same file                                                       |
| A9  | The new ticket form                                                                       | Staff type `ay` and press Arrow down and Enter            | Name and number are filled in, and the ticket isn't saved                                    | `apps/frontend/src/components/tickets/customer-fields.spec.tsx` |
| A10 | The same form                                                                             | Staff type digits of the number and choose with the mouse | The same                                                                                     | Same file                                                       |
| A11 | The lookup fails                                                                          | Staff type both and save                                  | The form says why there are no suggestions, and the ticket is saved                          | Same file                                                       |
| A12 | A customer was chosen                                                                     | Staff change the number                                   | The changed number is saved                                                                  | Same file                                                       |
| A13 | The whole app in a browser, at 390 and 1440 px                                            | Staff take in a second order for the same customer        | The list is readable and nothing is cut off                                                  | Manual, with pictures                                           |
| A14 | A customer without a number                                                               | Staff type part of the name and choose them               | The list says "No phone number", the number stays empty, and the ticket is saved without one | `apps/frontend/src/components/tickets/customer-fields.spec.tsx` |
| A15 | A customer with a number was chosen                                                       | Staff choose one without                                  | The number is removed, and WhatsApp messages are unticked                                    | Same file                                                       |
| A16 | Staff typed a number                                                                      | They choose a customer without one                        | The typed number and the choice about messages stay                                          | Same file                                                       |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md).
- Evidence for review, 26 December 2026: A1 to A12 **pass**, as part of 578 backend end-to-end tests and 646 frontend tests. Each important rule was also broken on purpose, and a test failed every time, except for one guard that has no visible effect.
- A13 **passes** in Chromium with production builds, on a copy of the trial data, with keyboard and mouse. It found that a second Escape emptied the field, which is fixed and has a test. Not checked: a screen reader, other browsers and a real phone.
- Customers without a number were added later on 26 December 2026. A2 and A14 to A16 **pass**, also as part of all tests. Each half of the rule about the number field was broken on purpose, and a test failed both times. Checked in Chromium with the trial data at 390 and 1280 px, without saving a ticket.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

A page per customer with notes, such as "allergic to perfume", would need a customer record of its own. Nobody asked for one yet, and it would be personal data to protect and to delete.
