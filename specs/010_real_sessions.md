# Shop computers and two-step sign-in

Status: Approved on 26 December 2026 under the standing agreement to recommended answers, with the recommended answer to every open question  
Owner: Shop owner for which computers stand in the shop, product and security for how sign-in works (roles proposed in the [implementation plan](../docs/IMPLEMENTATION_PLAN.md))  
Context: Stage 1 of the [implementation plan](../docs/IMPLEMENTATION_PLAN.md), the sign-in part of checks W1 and G1. Requirements: [WEB-01, SEC-01, OWNER-01, sections 3 and 11](../docs/PRD.md). Records: [data model §3](../docs/DATA_MODEL.md). Builds on [009 Staff access](009_staff_access.md). Replaces the trial script that marked sessions since [001 Ticket intake](001_ticket_intake.md).

Names of endpoints, fields and error codes below are **proposed**.

## Goal and scope

- User and job: Staff need to work at the counter by just signing in. The owner needs to be sure that nobody can do shop work, or see the shop, from elsewhere with only a password.
- Observable outcome: The owner registers the counter computer once. Everyone who signs in on it works at the shop. An owner who signs in anywhere else needs a code from their phone, and can then only do what a remote owner may do. Everyone else gets nothing there. A shop computer that nobody uses signs out by itself.
- In scope:
  - Two-step sign-in with an authenticator app for owners, with recovery codes, and a way back after losing the phone.
  - Registering the browser in use as a shop computer, a list of them, and removing one.
  - Signing out after 30 minutes without input at the shop, and after 12 hours in any case.
  - Refusals that say what to do next.
- Out of scope:
  - What a remote owner sees about overdue work ([OWNER-01](../docs/PRD.md)). That is the next spec.
  - Android phones, their enrolment and the 12-hour offline limit (SEC-02).
  - Codes by SMS or email, which need a paid provider. Passkeys.
  - A page with the history of these changes. It is kept in the database.

## Data model

| Field or state                                     | Type and allowed values                                                                                                                                | Default, owner, and lifetime                                                                                                                                              |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ShopComputer` (new)                               | Shop scope, name (1 to 60 characters), key hash, action ID and fingerprint, who registered it, when and in which session, and the same for its removal | Written by an owner. Never deleted. A removed one never works again                                                                                                       |
| Computer key (cookie)                              | 32 random bytes in an `HttpOnly` cookie, stored on the server only as a SHA-256 hash                                                                   | Set when the browser is registered. Lasts 400 days, the most that browsers allow, counted again from every sign-in at the shop                                            |
| `Session.shopComputerId` (new)                     | The shop computer on which this sign-in happened, or empty                                                                                             | Written once by Better Auth when it creates the session                                                                                                                   |
| `Session.secondFactor` (new)                       | Boolean                                                                                                                                                | `false`. `true` only for a session that Better Auth creates after checking a code or recovery code                                                                        |
| `Session.expiresAt`                                | As before                                                                                                                                              | At the shop, 30 minutes after the last input, and at most 12 hours after signing in. With a second factor elsewhere, 12 hours after signing in. Anything else, 30 minutes |
| `User.twoFactorEnabled`, `TwoFactor` (Better Auth) | The encrypted secret and recovery codes, failed attempts and a lock                                                                                    | Written by Better Auth only                                                                                                                                               |
| `StaffChange.kind`                                 | Adds `second_factor_reset`                                                                                                                             | Written with each reset                                                                                                                                                   |
| Context of a session (not stored)                  | `shop` or `remote`                                                                                                                                     | Worked out for every request, see below                                                                                                                                   |

Context, in this order:

1. The session has a shop computer: `shop`, if the computer isn't removed and the person is active at its shop. Otherwise no access.
2. The session has a second factor, and the person is an active owner: `remote`.
3. Anything else: no access.

The migration adds one table, Better Auth's `TwoFactor` table, and four columns. Existing sessions have neither a computer nor a second factor, so everyone signs in again. Accounts, tickets and history aren't touched. The table `session_context` with the old trial marks is no longer read or written. It stays for now, so that the previous version still works if a release has to be taken back.

### API

| Request                                        | Allowed session                                                                         | Result                                                                                                             |
| ---------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `GET /shop-session`                            | Any with access                                                                         | As before, plus `secondFactor`, `computerName` and `idleMinutes` (30 at the shop, otherwise `null`)                |
| `POST /shop-session/activity`                  | Any at the shop                                                                         | `204`. Moves the end of the session to 30 minutes from now, but not past 12 hours after signing in                 |
| `GET /second-factor`                           | Any signed-in person, about themselves                                                  | `200` with `{ isOn, setUp }`, where `setUp` is `allowed`, `not_owner` or `not_here`                                |
| `POST /second-factor/set-up`                   | An active owner for whom `setUp` is `allowed`                                           | `201` with `{ uri, recoveryCodes }`. Body: `{ password }`. Shown only this once                                    |
| `POST /api/auth/two-factor/verify-totp`        | Better Auth's own endpoint, after the password or while setting up                      | A new session with a second factor. Body: `{ code }`                                                               |
| `POST /api/auth/two-factor/verify-backup-code` | As above, after the password                                                            | The same with a recovery code, which then no longer works                                                          |
| `POST /staff/:id/second-factor/reset`          | An owner whose session has a second factor, for anyone at the shop including themselves | `200` with the person. Body: `{ actionId, membershipId }`. Signs the person out, except from the session that asks |
| `GET /shop-computers`                          | An owner                                                                                | `200` with `[{ id, name, registeredAt, registeredBy, removedAt, removedBy, isCurrent }]`, newest first             |
| `POST /shop-computers`                         | A `remote` owner                                                                        | `201` with the computer, and the key in a cookie. Body: `{ actionId, membershipId, name }`                         |
| `POST /shop-computers/:id/remove`              | An owner                                                                                | `200` with the computer. Body: `{ membershipId }`. Repeating it changes nothing                                    |

- `GET /shop-session` says why there is no access, all with status 403: `NOT_A_MEMBER`, `COMPUTER_NOT_REGISTERED`, and `SECOND_FACTOR_REQUIRED` for an owner. Other endpoints answer `403 FORBIDDEN`.
- `setUp` is `allowed` for a session at the shop, for a session with a second factor, and within 24 hours after the owner chose a password with a link.
- Better Auth's option to skip the code on a trusted device is refused, and so are its other two-factor endpoints, over HTTP.
- `GET /staff` also returns `secondFactor` for each person.

### Command

`shop:owner-link <email> --reset-second-factor` also resets the two-step sign-in, for an only owner who has lost both phone and recovery codes. Without the option it stays on, and the command says so.

## Invariants

- A password alone never gives access to a shop from a computer that isn't registered.
- A session never changes from `remote` to `shop`. That takes signing in on a registered computer.
- Only an owner with a second factor registers a computer or resets a second factor. Both are recorded with who did it and when.
- Whoever only knows an owner's password can't set up a second factor from elsewhere.
- A session ends on the server, whatever the page does.
- Nobody but the owner's phone and the owner sees the secret and the recovery codes. The key of a computer, the secret, codes and recovery codes are in no log, and not readable in the database.
- Rights of roles, payments and pickups stay as they are. A remote owner still can't change a ticket.

## Edge cases and open decisions

| Starting condition or event                                          | Expected behavior                                                                                                                                                                                                  | Decision owner if unresolved                     |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ |
| How the server knows that a session is at the shop                   | The owner registers the browser while sitting at the computer. No technique proves where a computer stands, so this is the owner's recorded word. An address on the internet or a location can change or be faked. | Settled at approval. Confirm with the shop owner |
| A new shop without any computer                                      | The owner opens the password link on the counter computer, signs in, sets up two-step sign-in, registers the computer, and signs in again                                                                          | Settled at approval                              |
| The owner signs in at the shop                                       | With two-step sign-in on, they enter a code there too. Without it, the password is enough at the shop, but they can't work from elsewhere                                                                          | Settled at approval                              |
| Someone saw the owner's password at the counter and tries it at home | No access. They can't set up two-step sign-in either, because that needs the shop or a fresh link                                                                                                                  | Settled at approval                              |
| Someone who knows an owner's password uses it on the shop computer   | They can do what the owner may do there, if the owner hasn't set up two-step sign-in. The page asks every owner to set it up                                                                                       | Settled at approval. Confirm with the shop owner |
| How long an unused shop computer stays signed in                     | 30 minutes without a key press, click, touch or scroll in any of its tabs. A minute before, the page says so. What was typed but not saved is lost                                                                 | Settled at approval. Confirm with the shop owner |
| The longest session                                                  | 12 hours after signing in, about one shift                                                                                                                                                                         | Settled at approval                              |
| A remote owner leaves the page open                                  | No 30-minute limit, because it is their own device. It ends after 12 hours                                                                                                                                         | Settled at approval. Confirm with the shop owner |
| Lists refresh by themselves every minute                             | That doesn't count as input                                                                                                                                                                                        | Settled at approval                              |
| The computer sleeps, or the reports of input don't arrive            | The server ends the session after 30 minutes anyway. The page notices as soon as it is used                                                                                                                        | Settled in SEC-01                                |
| The browser's cookies are cleared, or another browser is used        | It is no longer a registered computer. The owner registers it again and removes the old entry                                                                                                                      | Settled at approval                              |
| A computer is removed while someone works on it                      | Their next request is refused, and the page shows nothing from the shop any more. A change that already waited is refused too                                                                                      | Settled in SEC-01                                |
| The reply to a registration is lost                                  | "Check again" sends the same request. The browser gets a new key, and there is one computer                                                                                                                        | Settled in WEB-02                                |
| The phone is replaced                                                | The owner signs in with a code or recovery code, resets their own two-step sign-in, and sets it up on the new phone                                                                                                | Settled at approval                              |
| Phone and recovery codes are both lost                               | Another owner resets it, or whoever runs Laundy does with the command, after checking who is asking                                                                                                                | Settled at approval                              |
| Wrong codes                                                          | After 5 wrong codes, the password is asked again. After 10 in a row, nobody can sign in to that account for 15 minutes                                                                                             | Settled at approval                              |
| An owner stops being an owner                                        | Their sessions elsewhere lose access at once. They keep entering codes at the shop until an owner resets it                                                                                                        | Settled at approval                              |
| Someone who works at another shop signs in on this shop's computer   | No access here. For an owner with a second factor, it counts as elsewhere, for their own shop                                                                                                                      | Settled at approval                              |
| The same code is used twice within its 30 seconds                    | Better Auth accepts it. The password is still needed, and the time is short                                                                                                                                        | Settled at approval as a known limit             |

## Acceptance tests

Checks:

- **API:** `apps/backend/test/sessions.e2e-spec.ts`, `second-factor.e2e-spec.ts` and `shop-computers.e2e-spec.ts` (planned)
- **Page:** `apps/frontend/src/components/{account,computers,shop,staff}/*.spec.tsx` (partly planned)
- **Browser:** manual steps against production builds of both apps, recorded with browser and OS

| ID  | Given                                                                | When                                                                                                         | Then                                                                                                                                                        | Verification       |
| --- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| A1  | A new shop from `shop:create`                                        | The owner chooses a password, sets up two-step sign-in, registers the browser, and signs in again            | The owner is at the shop. An employee who signs in on the same browser with only a password can take in an order                                            | API, Browser       |
| A2  | A counter employee                                                   | They sign in in a browser that isn't registered, or that has a made-up key                                   | `GET /shop-session` returns `403 COMPUTER_NOT_REGISTERED`, every other shop endpoint `403`. The page says to use the shop's computer                        | API, Page          |
| A3  | An owner without two-step sign-in                                    | They sign in elsewhere                                                                                       | `403 SECOND_FACTOR_REQUIRED`. The page leads to setting it up                                                                                               | API, Page          |
| A4  | An owner with two-step sign-in                                       | They sign in elsewhere with password and code                                                                | After the password there is no session. After the code, the context is `remote`. Prices, staff and computers work, every ticket endpoint returns `403`      | API, Page, Browser |
| A5  | The same                                                             | They enter a wrong code 5 times, or 10 times over two sign-ins                                               | No session. After 5, the password is needed again. After 10, also the right code is refused for 15 minutes                                                  | API, Page          |
| A6  | The same                                                             | They sign in with a recovery code, then use it again                                                         | The first works, the second is refused                                                                                                                      | API, Page          |
| A7  | An owner whose password was chosen more than 24 hours ago            | Someone with only that password tries to set up two-step sign-in elsewhere, directly and through Better Auth | `403 FORBIDDEN` and `404`. Nothing is stored. At the shop, and within 24 hours of a link, it works                                                          | API, Page          |
| A8  | An owner setting up                                                  | The password or the code is wrong, or the page is closed before the code                                     | Two-step sign-in stays off, and it can be set up again from the start                                                                                       | API, Page          |
| A9  | Counter staff, a password-only owner at the shop, and a remote owner | Each registers a computer and resets a second factor                                                         | Only the remote owner can register, and only a session with a second factor can reset. The others get `403`, and nothing changes                            | API, Page          |
| A10 | The database and the logs                                            | A computer is registered and two-step sign-in set up and used                                                | The key, the secret, codes and recovery codes are in neither                                                                                                | API, Browser       |
| A11 | Someone at work on a shop computer                                   | The owner removes the computer                                                                               | Their next request, and a payment sent at the same moment 20 times over, is either recorded before the removal or refused. Signing in again gives no access | API, Page          |
| A12 | The computer of shop A                                               | Staff of shop B sign in on it, and the owner of B lists or removes A's computers                             | No access, an empty list and `404`. Also for two shops of one provider                                                                                      | API                |
| A13 | A registration whose reply is lost                                   | The same request is sent again, then once with another name                                                  | One computer, and the browser works. The other name gets `409 ACTION_CONTENT_MISMATCH`                                                                      | API, Page, Browser |
| A14 | A session at the shop                                                | Nothing is reported for 30 minutes                                                                           | The next request gets `401`, however often the lists were refreshed                                                                                         | API                |
| A15 | The same                                                             | Input is reported now and then, for 12 hours                                                                 | It works until 12 hours after signing in, and then gets `401`                                                                                               | API                |
| A16 | A remote session                                                     | It is used after 30 minutes, and after 12 hours                                                              | It works, then gets `401`                                                                                                                                   | API                |
| A17 | Two open tabs at the shop                                            | One is used and the other isn't, then neither is                                                             | Both stay signed in, then both warn a minute before, and then sign out and show nothing from the shop, also with Back                                       | Page, Browser      |
| A18 | The warning                                                          | A key is pressed                                                                                             | It disappears, and the session goes on                                                                                                                      | Page               |
| A19 | An owner with two-step sign-in, and one who lost the phone           | Another owner resets it, or they do so themselves                                                            | The person is signed out elsewhere, the history shows who did it, and it can be set up again as in A7                                                       | API, Page          |
| A20 | An only owner who has lost phone and codes, and a counter employee   | The operator runs `shop:owner-link` for each, with the option                                                | The owner can sign in with a new password alone, and set it up again. The employee is refused                                                               | API                |
| A21 | An owner with a `remote` session                                     | Another owner takes away the owner role                                                                      | The next request is refused                                                                                                                                 | API                |
| A22 | Sessions, tickets and accounts from before the migration             | It runs                                                                                                      | Nothing is lost, there is no drift, and old sessions have no access until the next sign-in                                                                  | API, manual        |
| A23 | The pages for signing in, two-step sign-in and computers             | Everything is done with only the keyboard                                                                    | Focus is always visible, never lost, and results are announced. The secret can also be typed in, without the picture                                        | Page, Browser      |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md), [backend guide](../apps/backend/AGENTS.md) and [frontend guide](../apps/frontend/AGENTS.md). Use the `add-backend-feature`, `add-api-query`, `add-form` and `handling-failures` skills.
  - `bun run lint:fix`
  - `bunx turbo run lint format:check check-types test build --ui=stream`
  - `bun run --cwd apps/backend test:e2e` (needs PostgreSQL)
  - `scripts/smoke-backend.sh` against the production image
- Evidence for review: A1 to A23 not run. Nothing is built yet.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

- **Why the context isn't stored.** It follows from three facts: the computer, the second factor and the membership. A stored copy could be out of date after any of them changes.
- **Why only an owner elsewhere registers a computer.** At a registered computer there is nothing to register. The rule also keeps an employee, or someone at the counter with the owner's password, from adding a computer of their own.
- **Existing shops.** After this release, nobody has access until an owner has registered a computer. An owner whose password is older than a day first needs a new link from whoever runs Laundy.
- **This settles two open decisions of the PRD** (section 11): how to verify at-shop access, and the timeout of a shared session. The PRD is updated with this change. The supported browsers stay open.
