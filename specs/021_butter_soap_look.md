# Butter soap look

Status: Approved on 27 December 2026. The user chose "Butter soap" from three previews on the real screens, approved the logo, and asked for both on every page. The user then asked for a loading screen with the logo and its bubbles moving  
Owner: Shop owner for the look and the logo  
Context: The logo is `laundy-logo.figcraft`, pages "Logo" and "Logo parts". Replaces the colours, shapes, fonts and logo of [014 Bag tag interface](014_bag_tag_interface.md). What is on each page, and where, stays as 014 and the later specs describe.

## Goal and scope

- User and job: Staff and owners use the same pages for the same work. They should feel warm, clean and fluffy, like soap.
- Observable outcome: Every page is cream with white cards, white foam under the header, and blue buttons. The number of an open ticket is on a bar of butter soap with bubbles. The logo is a bar of soap with the name pressed into it.
- In scope:
  - Colours, corners, shadows, fonts and the logo on every page, for every role, on computers and phones.
  - The icon in the browser tab and on a phone's home screen, and the banner in the README.
  - A loading screen: the soap bobs, its blue bubble swells, and other bubbles rise from behind it and pop. It fills the page while the app opens, or while another page takes longer than a second. A small one is on every page that is waiting for its content.
  - Two older faults that the check of every page found: on a phone, the open menu covered the warning that signing out had failed, and the date picker was wider than a narrow phone.
- Out of scope:
  - What pages say, what they ask, and the rules behind them.
  - The Laundy logo on the nota and the bag paper. Customers know the shop, not the app.
  - A dark theme. An installable app.

## Data model

Storage is unaffected. No field, endpoint or setting changes.

## Invariants

- Every button, field and message stays where it was and does what it did.
- Colour never carries a meaning alone. "Ready", "Not paid" and "late" stay in words.
- Text has a contrast of at least 4.5 to 1 with what is behind it, and the edge of a field at least 3 to 1.
- The keyboard focus stays visible on white, cream, butter and blue.
- Only movement that the browser can draw without working out the page again is used while it loads. Nothing moves for people who have asked their device for less movement.
- The papers are black on white, and fit 58 mm, 80 mm and A4.

## Edge cases and open decisions

| Starting condition or event                     | Expected behavior                                                      | Decision owner if unresolved                             |
| ----------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------- |
| A logo on a butter surface                      | The bar is white, because a butter bar would disappear                 | Settled in the approved design                           |
| A ticket number of six digits                   | It gets smaller and stays inside the line that is pressed into the bar | Settled here                                             |
| A warning at the very top of a page             | Its text starts below the foam                                         | Settled here                                             |
| The fonts haven't loaded yet                    | The page shows in the computer's own font, then changes                | Settled here                                             |
| Another business has the name or a mark like it | Not checked                                                            | Shop owner, before signs are printed or it is registered |

## Acceptance tests

| ID  | Given                                                             | When                            | Then                                                                                                                                                    | Verification                                                                       |
| --- | ----------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| A1  | The pages of the counter, processing, owner and signed-out person | Each is opened before and after | The same buttons, fields and texts are there, in the same order                                                                                         | Manual, with pictures at 390 and 1280 pixels                                       |
| A2  | The colours in `globals.css`                                      | Their contrast is calculated    | Text has at least 4.5 to 1 and the edge of a field at least 3 to 1                                                                                      | `apps/frontend/src/styles.spec.ts`                                                 |
| A3  | Pages at 320, 360, 390, 768, 1024, 1280 and 1440 pixels           | They are opened                 | Nothing is wider than the window, also with a long name and the number W-999999                                                                         | Manual, measured in Chromium                                                       |
| A4  | An order that is cancelled, on hold, or without a connection      | It is opened                    | The warning is on red, in words, above the next step                                                                                                    | Manual, with pictures                                                              |
| A5  | A paid and an unpaid ticket                                       | Their papers are printed        | One page each at 58 mm, 80 mm and A4, in black only                                                                                                     | Manual, as PDF                                                                     |
| A6  | An open menu on a phone                                           | Signing out can't be confirmed  | The menu closes, "You may still be signed in" shows, and the focus is on "Menu"                                                                         | `apps/frontend/src/components/shop/shop-layout.spec.tsx`                           |
| A7  | A page that is opened                                             | The server hasn't answered yet  | The logo moves in the middle of the page, with "Loading…", or "Disconnected. Waiting for the network…" without a connection. "Sign out" stays available | `apps/frontend/src/components/shop/shop-layout.spec.tsx`, and manual with pictures |
| A8  | A device that is set to less movement                             | A page is loading               | The logo stands still, without the rising bubbles                                                                                                       | Manual, with a picture                                                             |
| A9  | A slow connection                                                 | Another page is opened          | The old page stays for a second, then the loading screen shows until the new one is there                                                               | Manual, with the code held back for 3.5 seconds                                    |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md).
- Evidence for review, 27 December 2026:
  - A1: Pass. Pictures of every page before and after. A comparison of the code with the version before it found the same texts, fields, buttons and labels; only the logo, the bubbles, A6 and the loading screen of A7 differ.
  - A2: Pass. The tests fail when a colour is made too light.
  - A3: Pass at all seven widths.
  - A4: Pass.
  - A5: Pass as PDF. Not tried on a receipt printer.
  - A6: Pass.
  - A7, A8, A9: Pass, at 390 and 1280 pixels.
  - Only Chromium was used. Firefox, Safari and a screen reader were not tried. The owner's overview at the shop's computer needs two-step sign-in, and was checked with made-up answers from the server.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

Colours and shapes are in `apps/frontend/src/styles/globals.css`, the logo in `apps/frontend/src/components/brand/logo.tsx`, and its small version in `apps/frontend/public/icon.svg`, and the loading screen in `apps/frontend/src/components/brand/loading.tsx`. The fonts are Fredoka for titles, numbers and amounts, and Nunito for the rest. Both are under the SIL Open Font License, which is beside them in `apps/frontend/public/fonts`.
