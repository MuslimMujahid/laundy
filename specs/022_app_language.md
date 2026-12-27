# App language

Status: Replaced on 27 December 2026 by [028](028_shop_language.md): the shop has one language, which its owner chooses, also for customers. How texts are translated still counts. Approved on 27 December 2026. The user asked for "language setting between English and Indonesia". The rest follows the recommendations, which the user approved in advance  
Owner: Shop owner for the Indonesian wording  
Context: LANG-01 in [the PRD](../docs/PRD.md). Replaces "the app stays English" in [001](001_ticket_intake.md), [014](014_bag_tag_interface.md), [017](017_whatsapp_messages.md) and [018](018_nota.md).

## Goal and scope

- User and job: Staff who read Indonesian more easily than English take in, find and hand over laundry in Indonesian. A colleague at the same shop may prefer English.
- Observable outcome: "English" and "Indonesia" are on the sign-in page and beside everyone's own name. Choosing one changes the whole app at once, without losing what is typed.
- In scope:
  - Every text of the app in both languages, with messages of the server, dates, times, amounts and weights.
  - A choice for each person, which goes with them to every computer.
  - The language of the browser until someone chooses.
  - A comma in a weight, such as `2,5`.
- Out of scope:
  - The nota, the bag paper and the WhatsApp messages. Customers read those, so they stay Indonesian.
  - What people typed themselves: names of services, reasons and terms.
  - A language for the whole shop, and other languages.

## Data model

| Field or state               | Type and allowed values      | Default, owner, and lifetime                                                                                  |
| ---------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `membership.language`        | `en` or `id`, or empty       | Empty until the person chooses. Only they can write it. It stays until they choose again                      |
| Cookie `laundy_language`     | `en` or `id`                 | The last language of this browser, for the sign-in page and the first page from the server. Expires in a year |
| `PUT /shop-session/language` | `{ membershipId, language }` | Saves the choice of the signed-in person. `GET /shop-session` returns it as `language`                        |

Existing people have no language, and see the one of their browser. No other record changes, and nothing that is stored depends on the language.

## Invariants

- The server only changes the language of the person who is signed in, and refuses a page that somebody else opened.
- The language changes how something is written, never an amount, a time, a status or what someone may do.
- A quantity that was written in one language is read the same in the other. An unclear one, such as `1.500` kg, is refused in both.
- Every English text has an Indonesian one with the same parts, or the app doesn't build.
- The server writes each page in the language of whoever asked for it, also when several people ask at once.

## Edge cases and open decisions

| Starting condition or event                         | Expected behavior                                                                                    | Decision owner if unresolved        |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Nobody chose a language in this browser             | The first one of the browser that Laundy has, or else English                                        | Settled here                        |
| Two people share a computer                         | Each sees their own language after signing in. The sign-in page keeps the last one                   | Settled here                        |
| The choice can't be saved                           | "The language wasn't changed" shows, and the language stays as it was                                | Settled here                        |
| The server sends a message without a translation    | The page shows its own Indonesian text instead                                                       | Settled here                        |
| A message about something that failed is on screen  | It may stay in the old language until it goes away                                                   | Settled here                        |
| The word for something isn't what the shop calls it | It is changed in `indonesian.ts`. The wording was not yet read by anyone who works in a laundry shop | Shop owner, before the shop uses it |

## Acceptance tests

| ID  | Given                                                | When                                           | Then                                                                                                        | Verification                                             |
| --- | ---------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| A1  | A counter employee with a half-filled order          | They choose "Indonesia"                        | The page, its title and `lang` are Indonesian. The name, `3.5` kg, the promise and Rp24.500 are still there | `staff-language.spec.tsx`, and manual in Chromium        |
| A2  | They chose Indonesian on one computer                | They sign in on another                        | It is in Indonesian. A colleague still has their own language                                               | `sessions.e2e-spec.ts`, and manual in Chromium           |
| A3  | Someone else has signed in since the page was opened | The old page sends a choice                    | 409 `SESSION_CHANGED`, and nobody's language changes                                                        | `sessions.e2e-spec.ts`                                   |
| A4  | Nobody signed in, or someone who was deactivated     | A choice is sent                               | 401 or 403                                                                                                  | `sessions.e2e-spec.ts`                                   |
| A5  | No connection, or a server that fails                | Someone chooses the other language             | "The language wasn't changed" shows, the language stays, and choosing again works                           | `staff-language.spec.tsx`, and manual in Chromium        |
| A6  | A browser in Indonesian, English or Dutch            | The sign-in page is opened                     | It is in Indonesian, English and English                                                                    | `language.spec.ts`, and manual with 300 requests at once |
| A7  | The sign-in page with an email address typed         | "Indonesia" is chosen                          | The address is still there, and errors that show are translated                                             | `staff-language.spec.tsx`                                |
| A8  | The source code                                      | The tests run                                  | No component shows a text outside `t`, no translation is unused, and the parts of both languages match      | `texts.spec.ts`                                          |
| A9  | Every page for each role, in Indonesian              | It is opened at 320, 390, 1024 and 1280 pixels | Nothing is wider than the window, and only what people typed is in English                                  | Manual, measured in Chromium                             |
| A10 | Indonesian                                           | Amounts, weights and times are shown           | `Rp54.000`, `3,5 kg` and `28 Desember 2026, 14.00`                                                          | `language.spec.ts`                                       |
| A11 | A weight field                                       | `2,5`, `2.5`, `1.500` and `1,500` are typed    | The first two are 2.5 kg, and the others are refused                                                        | `pricing.spec.ts`                                        |
| A12 | English                                              | The app is used as before                      | Every text is the same as before this change, apart from the new control                                    | The tests from before this change                        |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md).
- Evidence for review, 27 December 2026:
  - A1 to A12: Pass.
  - Only Chromium was used. Firefox, Safari and a screen reader were not tried.
  - The Indonesian wording has not been read by anyone from a shop.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

The texts are in `apps/frontend/src/lib/i18n/indonesian.ts`, by their English text, and those of the server in `server-messages.ts` beside it. `apps/frontend/AGENTS.md` says how to add one.
