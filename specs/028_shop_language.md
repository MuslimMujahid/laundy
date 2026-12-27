# One language for the shop

Status: Approved on 27 December 2026. The project owner asked for one setting of the owner that affects all texts, and confirmed that English applies to what customers read too  
Owner: Shop owner for the wording in both languages  
Context: LANG-01 in [the PRD](../docs/PRD.md). Replaces the choice of each person in [022](022_app_language.md), and "always Indonesian" for customers there, in [017](017_whatsapp_messages.md), [018](018_nota.md), [020](020_pay_now_or_on_collection.md), [025](025_home_delivery.md) and [026](026_home_pickup.md). The setting is on a page of [027](027_settings_page.md).

## Goal and scope

- User and job: The owner decides once in which language the shop works, instead of every person choosing for themselves.
- Observable outcome: An owner chooses English or Indonesian under Settings, Shop. The app of everyone in the shop, the papers and the WhatsApp messages are then in that language.
- In scope: The setting, every paper and every WhatsApp message in English, and the language before anyone signed in.
- Out of scope: A language for one person or one customer. A different one for customers than for staff. Translating what people typed, such as names of services, names of promos and fees, reasons, and the terms on the nota. Other languages.

## Data model

| Field or state           | Type and allowed values      | Default, owner, and lifetime                                                                           |
| ------------------------ | ---------------------------- | ------------------------------------------------------------------------------------------------------ |
| `shop.language`          | `en` or `id`                 | `id`, also for every shop that exists. Only an owner writes it, at the shop or elsewhere               |
| Cookie `laundy_language` | `en` or `id`                 | The language of the shop that this browser showed last, for the pages before signing in                |
| `PUT /shop-language`     | `{ membershipId, language }` | Saves it. Saying the same again changes nothing. `GET /shop-session` returns it as `shop.language`     |
| `membership.language`    | Dropped                      | It had what each person chose before. The owner of the product agreed to delete it on 27 December 2026 |

`PUT /shop-session/language` and `language` of the session are gone. Every shop starts in Indonesian, so customers keep getting what they got.

## Invariants

- Only an owner can change it, and the server refuses a page that somebody else opened.
- Papers and messages are never in another language than the setting, as far as this browser and the server know it.
- The language changes how something is written, never an amount, a time, a status or what someone may do.
- One order never gets the same message twice, also when the language changes in between.
- Every text has both languages with the same parts, or the app doesn't build.

## Edge cases and open decisions

| Starting condition or event                      | Expected behavior                                                                                           | Decision owner if unresolved |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ---------------------------- |
| A colleague has a page open when it changes      | Their page changes within a minute, or when they return to it. What they typed stays                        | Settled here                 |
| A paper is printed in that minute                | It can still be in the old language. Nothing else on it is different                                        | Settled here                 |
| A message waits to be sent when it changes       | It is sent in the language of the moment of sending                                                         | Settled here                 |
| Nobody signed in with this browser before        | The first language of the browser that Laundy has, or else English. The sign-in page has no choice any more | Settled here                 |
| The choice can't be saved, or the reply is lost  | "The language wasn't changed" or that it isn't sure, and choosing again is safe                             | Settled here                 |
| Terms that the owner wrote in the other language | They stay as they are. The page says that Laundy doesn't translate them                                     | Settled here                 |

## Acceptance tests

| ID  | Given                                                                                                           | When                                       | Then                                                                               | Verification                                           |
| --- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------- | ------------------------------------------------------ |
| A1  | An owner at the shop, and one elsewhere                                                                         | Each chooses English                       | Everyone's session in that shop says English. Another shop keeps its own           | `shop-language.e2e-spec.ts`                            |
| A2  | Counter staff, processing staff, someone of another shop, nobody signed in, and a page that someone else opened | A choice is sent                           | 403, 403, 409, 401 and 409, and nothing changes                                    | `shop-language.e2e-spec.ts`                            |
| A3  | Another language, or none                                                                                       | It is sent                                 | 400, and nothing changes                                                           | `shop-language.e2e-spec.ts`                            |
| A4  | A new shop, and one from before this change                                                                     | Someone signs in                           | The app, papers and messages are Indonesian                                        | `shop-language.e2e-spec.ts`, and the copied trial data |
| A5  | An owner with something typed in the terms                                                                      | They choose the other language             | The whole page changes at once, with the example of the nota. What was typed stays | `language-setting.spec.tsx`                            |
| A6  | No connection, or a server that fails                                                                           | They choose                                | The failure shows beside the choice, the language stays, and choosing again works  | `language-setting.spec.tsx`                            |
| A7  | A colleague's open page                                                                                         | It checks the session again                | It is in the new language, and what was typed stays                                | `language-setting.spec.tsx`                            |
| A8  | The sign-in page, after English was used here                                                                   | It is opened                               | It is in English, and has no choice of language                                    | `language-setting.spec.tsx`, and manual                |
| A9  | An order with every part, in English                                                                            | Each paper is printed                      | The nota, the bag paper and both slips are in English, with Rp54,000 and 3.5 kg    | `print-papers.spec.tsx`, and as PDF                    |
| A10 | The same in Indonesian                                                                                          | Each paper is printed                      | They are as before this change                                                     | `print-papers.spec.tsx`                                |
| A11 | Each WhatsApp message, for collection and delivery                                                              | It is written in English and in Indonesian | English texts, and the Indonesian ones as before                                   | `message-text.spec.ts`                                 |
| A12 | A message that waits                                                                                            | The language changes, then it is sent      | One message, in the new language                                                   | `whatsapp-messages.e2e-spec.ts`                        |
| A13 | The source code                                                                                                 | The tests run                              | No component or paper shows a text outside `t`                                     | `texts.spec.ts`                                        |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md).
- Migrations: `20261228000000_add_shop_language` adds one column with a default. `20261228010000_drop_membership_language` drops the column that nothing uses any more. A backend from before the second one reads that column, so replace the backend first and then run it.
- Evidence for review, 27 December 2026: A1 to A4 and A12 **pass** in the backend end-to-end tests, A11 in its unit test, and A5 to A10 and A13 in the frontend tests. A4 also **passes** on a copy of the trial data, where the migration gave both shops Indonesian. In the browser: the language was changed with an unsaved address on the page, then without a connection, and again with one. The nota, the bag paper and the slip of the courier were printed for one order in both languages. The English ones also fit paper of 58 mm. Not run: a real WhatsApp message in English, because no number is connected to the test server.
- When expected behavior changes, update the affected criterion and its check in the same review.
