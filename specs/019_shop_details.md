# The shop's address, phone number and terms

Status: Approved on 27 December 2026. The project owner asked for the shop's address, phone number and terms on the nota. The other answers below are the recommended ones, under the standing agreement  
Owner: Shop owner for the texts, product for the rest (roles proposed in the [implementation plan](../docs/IMPLEMENTATION_PLAN.md))  
Context: Requirements: [NOTA-01](../docs/PRD.md). Builds on [018 Nota](018_nota.md), and saves like [the price list](008_service_prices.md).

This settles the open row of [spec 018](018_nota.md) about the shop's address, phone number and terms.

Names of endpoints, fields, texts and limits below are **proposed**.

## Goal and scope

- User and job: A customer at home wants to know where the shop is, how to reach it, and what was agreed about lost, damaged or uncollected laundry. The owner wants to write that once.
- Observable outcome: The owner fills in the three texts on one page, and sees at once how they look. From then on they are on every nota.
- In scope: The page, the three texts on the nota, and who set them when.
- Out of scope: The shop's name, a logo, opening hours, the texts in WhatsApp messages, different texts per service, showing older versions in the app, and proof that a customer agreed to the terms.

## Data model

| Field or state                | Type and allowed values                                            | Default, owner, and lifetime                                                               |
| ----------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `shop_details`                | One row per version, unique per shop and version                   | None for an existing or new shop. Only added to, like price lists. The highest counts      |
| `shop_details.address`        | Text of at most 200 characters and 4 lines, or empty               | Empty. Set by an owner                                                                     |
| `shop_details.phone`          | One line of at most 60 characters with at least 5 digits, or empty | Empty. Set by an owner. Free text, because shops write "WA 0812…" and list several numbers |
| `shop_details.terms`          | Text of at most 1,000 characters and 20 lines, or empty            | Empty. Set by an owner                                                                     |
| Who, session, action and time | As for a price list                                                | Fixed                                                                                      |

`GET /shop-details` gives the current version, or version 0 and no texts. `POST /shop-details` saves the next one. Existing records don't change.

## Invariants

- Only an owner of the shop changes the texts, at the shop or elsewhere with two-step sign-in. Whoever works at the shop may read them. Nobody else can do either.
- A repeated request counts once. A change that is based on an older version is refused, so nobody overwrites someone else's texts unseen.
- No version is ever changed or deleted.
- The nota has the texts exactly as saved, with their line breaks, and nothing in place of an empty one.
- A nota is never printed while the texts are unknown or may be out of date.

## Edge cases and open decisions

| Starting condition or event                        | Expected behavior                                                                                                                                                       | Decision owner if unresolved                                                       |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Which terms an older ticket shows                  | The current ones, like the address. The paper that the customer has shows what it said then, and the versions remain                                                    | Settled with the recommendation                                                    |
| What the terms should say                          | Laundy suggests nothing. They are the shop's promises, and consumer law limits them                                                                                     | Open for the shop owner. Recommended: let someone who knows the law read them once |
| Nothing filled in                                  | The nota looks as before. In the menu under an owner's name, the page is called "Set up shop details", like the two-step sign-in there. Nothing about it is on a ticket | Settled with the recommendation                                                    |
| One is emptied again                               | It disappears from the nota                                                                                                                                             | Settled with the recommendation                                                    |
| Spaces around a line, or several empty lines       | Removed, or reduced to one                                                                                                                                              | Settled with the recommendation                                                    |
| Another owner saved while this one was typing      | What was typed stays. The page says so, and asks whether to keep it or to show the new texts                                                                            | Settled with the recommendation                                                    |
| The reply to a save is lost                        | "Outcome unknown", and checking again sends the same change                                                                                                             | Settled as for prices                                                              |
| Terms that make the nota longer than a sheet of A4 | It continues on the next page. A receipt is as long as it needs                                                                                                         | Settled with the recommendation                                                    |
| A backup is restored                               | The texts are those of the backup. The owner checks them                                                                                                                | Settled with the recommendation                                                    |

## Acceptance tests

| ID  | Given                                                                     | When                           | Then                                                                                 | Verification                                                      |
| --- | ------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| A1  | A shop without texts                                                      | An owner saves all three       | Version 1 with the texts, who and when                                               | `apps/backend/test/shop-details.e2e-spec.ts`                      |
| A2  | Saved texts                                                               | An owner empties the address   | Version 2 without an address. Version 1 is still stored as it was                    | Same file                                                         |
| A3  | Texts with extra spaces and empty lines                                   | They are saved                 | Clean lines, with the line breaks                                                    | Same file                                                         |
| A4  | A text too long, too many lines, a phone number without digits, no change | They are sent                  | 400, and nothing is stored                                                           | Same file                                                         |
| A5  | Counter and processing staff                                              | They read, and try to change   | They can read. The change gets 403                                                   | Same file                                                         |
| A6  | An owner of another shop                                                  | They read and save             | Only their own shop's texts are read or changed                                      | Same file                                                         |
| A7  | An expired session, a deactivated owner, an owner with only a password    | They read or save              | 401 or 403, and nothing is stored                                                    | Same file                                                         |
| A8  | The same request twice, also at once                                      | They are sent                  | One version. Other content under the same action ID gets 409                         | Same file                                                         |
| A9  | A change based on an older version                                        | It is sent                     | 409 `DETAILS_CHANGED`, and nothing is stored                                         | Same file                                                         |
| A10 | The page                                                                  | An owner types                 | The example nota shows it before it is saved                                         | `apps/frontend/src/components/shop-details/shop-details.spec.tsx` |
| A11 | A text that is too long, or a phone number without digits                 | An owner saves                 | The reason at the field, and nothing is sent                                         | Same file                                                         |
| A12 | A lost reply                                                              | An owner checks again          | The same action ID is sent, then "Saved"                                             | Same file                                                         |
| A13 | Another owner saved first                                                 | An owner saves what they typed | What they typed is still there, and they choose                                      | Same file                                                         |
| A14 | A ticket, and a shop with all three texts                                 | Staff print its nota           | Address and phone number under the name, and the terms below, with their line breaks | `apps/frontend/src/components/nota/print-nota.spec.tsx`           |
| A15 | The texts can't be loaded                                                 | Staff want to print            | No print window, and the page says so. A second press works once they can be loaded  | Same file                                                         |
| A16 | A shop without texts, and one with them                                   | An owner opens the menu        | "Set up shop details", and "Shop details". Counter staff have no such menu           | `apps/frontend/src/components/shop/shop-layout.spec.tsx`          |
| A17 | All three texts at their limits                                           | It is printed at 58 mm and A4  | Nothing is cut off, and nothing else is on the paper                                 | Manual, with pictures                                             |
| A18 | A copy of the development database                                        | The migration runs             | Every ticket, payment and handover is the same as before                             | Manual                                                            |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md).
- Evidence for review, 27 December 2026: A1 to A9 **pass**, as part of 606 backend end-to-end tests. A10 to A16 **pass** in the frontend tests. Eight rules of the server and twelve of the pages were broken on purpose, and a test failed every time. One of them first went unnoticed, so its test was added.
- A17 **passes** in Chromium, for usual texts and for texts at all three limits. At 58 mm everything is between 5 and 53.1 mm. At the limits the nota is 345 mm long on receipt paper and takes two sheets of A4, each with a margin of 15 mm or more.
- A18 **passes**: every shop, ticket, service line, payment and handover was the same after the migration, on the copy and then in the development database.
- The page was used with only a keyboard, and at 320, 390, 1024 and 1280 px nothing is cut off. Counter staff who open it only read that the owner sets these texts.
- Not tried: a real receipt printer, a screen reader, and other browsers.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

- Terms on a nota aren't automatically binding. Under Indonesian consumer law a business can't exclude its responsibility just by writing so, which is why Laundy doesn't offer a ready-made text.
