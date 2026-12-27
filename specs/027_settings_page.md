# Settings page

Status: Approved on 27 December 2026. The project owner asked to fold parts of the menu into a settings page, and agreed to this layout  
Owner: Shop owner and product  
Context: SET-01 in [the PRD](../docs/PRD.md). Changes where the pages of [008](008_service_prices.md), [019](019_shop_details.md), [017](017_whatsapp_messages.md), [024](024_promos.md), [025](025_home_delivery.md) and [026](026_home_pickup.md) are, and the menu of [014](014_bag_tag_interface.md). What those pages do stays the same.

## Goal and scope

- User and job: An owner sets up the shop now and then, and does everyday work in between. Setting up was spread over two links in the menu, three tabs under Prices and four links under their name.
- Observable outcome: The menu has only everyday work. Everything that an owner sets up for the shop is behind one link, "Settings".
- In scope: The list of settings, a side menu beside each of them from 1280 pixels, one refusal for everyone else, and the old addresses.
- Out of scope: New settings, other than the language in [028](028_shop_language.md). Search in the settings. Settings for one person, apart from two-step sign-in, which stays under their name.

## Data model

Nothing is stored. Every page reads and saves the same records as before.

| Page                | Address               | Before             |
| ------------------- | --------------------- | ------------------ |
| List of settings    | `/settings`           | New                |
| Shop                | `/settings/shop`      | `/shop-details`    |
| Prices              | `/settings/prices`    | `/prices`          |
| Promos              | `/settings/promos`    | `/prices/promos`   |
| Pickup and delivery | `/settings/delivery`  | `/prices/delivery` |
| Staff               | `/settings/staff`     | `/staff`           |
| Computers           | `/settings/computers` | `/computers`       |
| WhatsApp messages   | `/settings/whatsapp`  | `/whatsapp`        |

## Invariants

- Only an owner sees the link and the pages, at the shop or elsewhere. The server keeps checking every request itself.
- An address from before leads to the same page as before.
- No setting is lost, and none asks for more than it did.

## Edge cases and open decisions

| Starting condition or event                 | Expected behavior                                                                | Decision owner if unresolved |
| ------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------- |
| Someone without the owner role opens a page | "Only the owner can change the settings", and nothing of the page is loaded      | Settled here                 |
| The shop has no texts for its nota yet      | The list says so at "Shop". Before, the menu said "Set up shop details"          | Settled here                 |
| A window below 1280 pixels, or a phone      | Each page has a link back to the list, so that no page has less room than before | Settled here                 |
| An owner without the counter role           | The same menu, without "New ticket" and "Pickups"                                | Settled here                 |

## Acceptance tests

| ID  | Given                                     | When                            | Then                                                                                                  | Verification                 |
| --- | ----------------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------- |
| A1  | An owner at the shop, and one elsewhere   | They open the menu              | It has "Settings", and no Prices or Staff. Under their name are only two-step sign-in and signing out | `shop-layout.spec.tsx`       |
| A2  | Counter staff, and processing staff       | They open the menu              | It has no "Settings"                                                                                  | `shop-layout.spec.tsx`       |
| A3  | An owner                                  | They open "Settings"            | All seven pages are listed with what they are for, and each link leads to its page                    | `settings.spec.tsx`          |
| A4  | A shop without texts, and one with them   | The list is opened              | Only the first says that nothing was filled in                                                        | `settings.spec.tsx`          |
| A5  | Counter staff                             | They open the address of a page | The refusal, and no request for what is on the page                                                   | `settings.spec.tsx`          |
| A6  | An owner on any page of the settings      | They look at the side menu      | It marks the page that is open, also for a screen reader                                              | `settings.spec.tsx`          |
| A7  | The seven addresses from before           | Each is opened                  | The page of now opens                                                                                 | `settings.spec.tsx`          |
| A8  | 390, 1024 and 1440 pixels, both languages | Every page is opened            | Nothing is wider than the window, and the menu stays on one line from 1024 pixels                     | Manual, measured in Chromium |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md).
- Evidence for review, 27 December 2026: A1 to A7 **pass** in the frontend tests. A8 **passes**: all eight pages were measured in Chromium at 390, 1024, 1280 and 1440 pixels, in both languages. None is wider than the window, and the menu stays on one line, also with "Pickups" in it. The seven addresses from before were also opened in the browser.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

The daily payments and the reports stay in the menu. They are for looking, not for setting up.
