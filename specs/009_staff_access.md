# Staff access set by the owner

Status: Built on 26 December 2026. Approved the same day under the standing agreement to recommended answers, with the recommended answer to every open question  
Owner: Shop owner for who gets access, product and security for how accounts work (roles proposed in the [implementation plan](../docs/IMPLEMENTATION_PLAN.md))  
Context: Stage 1 of the [implementation plan](../docs/IMPLEMENTATION_PLAN.md), the staff part of check W1, and check G1. Requirements: [WEB-01, SEC-01, OWNER-01, section 3](../docs/PRD.md). Records: [data model §3](../docs/DATA_MODEL.md). Replaces the open sign-up that [001 Ticket intake](001_ticket_intake.md) allowed until owners could add staff.

Missing prerequisites for real use: a real way to tell that a session is at the shop or is the owner elsewhere, with a second sign-in factor. Today only a trial script marks sessions. That is the next spec.

Names of endpoints, fields and error codes below are **proposed**.

## Goal and scope

- User and job: The owner needs to give each employee their own way in, with only the rights their work needs, and to take it away when they leave.
- Observable outcome: The owner adds a person, hands them a link, and that person chooses a password only they know. Roles can change at any time, and a person who is deactivated is signed out at once.
- In scope:
  - A list of the shop's people with their roles and whether they can sign in.
  - Adding a person, changing roles, deactivating and reactivating.
  - A one-time link to choose a password, for a new person and for a forgotten password.
  - Closing public sign-up, and the account changes that would alter the history.
  - Two commands for whoever runs Laundy: create a shop with its first owner, and make a password link for an owner.
- Out of scope:
  - Sending email. The owner passes the link on. An email service would be a paid provider, which the PRD leaves open.
  - Correcting a name or email address. The owner deactivates the person and adds them again.
  - Changing your own password while signed in, a second sign-in factor, and one person working for several shops with one account.
  - A page with the history of access changes. It is kept in the database.

## Data model

| Field or state               | Type and allowed values                                                                                                                  | Default, owner, and lifetime                                                                                        |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `Membership.revision` (new)  | Whole number from 1                                                                                                                      | 1 at first. Goes up with every change of roles or activity, so a change based on an old page is refused             |
| `Membership.active`, `roles` | As before. At least one role                                                                                                             | Written by an owner                                                                                                 |
| `StaffChange` (new)          | Shop scope, action ID, the person, who changed it, session, kind (`added`, `access`, `password_link`), content, roles and activity after | Written once with the change, never changed or deleted                                                              |
| Password link (Better Auth)  | A random token of 32 bytes, stored only as a hash                                                                                        | Valid for 24 hours and once. A new link, a deactivation and a chosen password end every earlier link of that person |
| Sign-in state (not stored)   | `ready` or `no_password`                                                                                                                 | Worked out by the API from whether the account has a password                                                       |

Existing members get revision 1 and keep their roles, passwords and sessions. Tickets aren't touched. Names in the history stay those of the account, which now nobody can change.

### API

| Request                         | Allowed session                        | Result                                                                                                            |
| ------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `GET /staff`                    | `owner`, in `shop` or `remote` context | `200` with `[{ membershipId, name, email, roles, active, signIn, revision }]`, by name                            |
| `POST /staff`                   | As above                               | `201` with the person. Body: `{ actionId, membershipId, name, email, roles }`                                     |
| `POST /staff/:id/access`        | As above                               | `200` with the person. Body: `{ actionId, membershipId, expectedRevision, roles, active }`                        |
| `POST /staff/:id/password-link` | As above                               | `201` with `{ token, expiresAt }`. Body: `{ membershipId }`. The token is never shown again                       |
| `POST /api/auth/reset-password` | Nobody needs to be signed in           | Better Auth's own endpoint, `{ token, newPassword }`, with 8 to 128 characters. Ends every session of that person |

- In a body, `membershipId` is the person who opened the page, as in spec 005. `:id` is the person being changed.
- New codes, all with status 409: `EMAIL_TAKEN`, `STAFF_CHANGED` for an old revision, and `OWN_ACCESS` for an owner changing themselves. A person of another shop gets `404 NOT_FOUND`.
- A change that changes nothing, a missing role, an unknown role, or an invalid name or email address gets `400 BAD_REQUEST`. Repeats of an action ID work as in spec 008.
- Every change locks the shop and reads the owner's access again afterwards. **From now on, intake and every ticket change do the same**, so access that ended while a request waited no longer counts. This also covers a change of `operatingMode`.
- Better Auth's `/sign-up/email`, `/update-user`, `/change-email`, `/delete-user` and `/request-password-reset` are refused.

### Commands

Both run where the backend runs, also in its production image, and print the link once:

- `shop:create --provider … --shop … --time-zone … --mode web --owner-name … --owner-email …`
- `shop:owner-link <email>`, only for an active owner. This is the way back when the only owner has forgotten their password.

## Invariants

- Only an owner changes access, and only in their own shop.
- A shop never loses its last active owner through Laundy, because nobody can change their own access.
- Nobody but the person who opened the link knows the password. Laundy never shows, logs or stores a password or a link as plain text.
- A deactivated person can't do anything from the moment the change is saved, in any open page or session, and also not once they are reactivated without signing in again.
- Tickets, payments and history keep the name of someone who left.
- Nobody can create an account without an owner or whoever runs Laundy, or change the name that the history shows.

## Edge cases and open decisions

| Starting condition or event                                        | Expected behavior                                                                                                                       | Decision owner if unresolved                     |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| How a new person gets a password                                   | Through the one-time link. The owner never chooses or sees it, so actions recorded in someone's name are theirs.                        | Settled at approval                              |
| The owner opens someone's link themselves                          | Possible, and unavoidable without email. It is recorded who made the link, and the real person can no longer sign in, so it is noticed. | Settled at approval. Confirm with the shop owner |
| An owner forgets their password                                    | Another owner makes a link. If there is none, whoever runs Laundy does.                                                                 | Settled at approval                              |
| The email address already has an account, here or at another shop  | `409 EMAIL_TAKEN`. The page says to use another address. It doesn't say where the account is.                                           | Settled at approval                              |
| Adding someone stops halfway                                       | Nothing is saved, neither an account nor access. The same address can be added again.                                                   | Settled at approval                              |
| An owner wants to change their own roles or leave                  | Another owner does it. The page says so.                                                                                                | Settled at approval                              |
| Two owners change each other at the same moment                    | The first counts. The second is no longer an owner by then and gets `403`.                                                              | Settled at approval                              |
| Someone's role is taken away while their page is open              | The next request is refused. The page catches up when it is next shown.                                                                 | Settled in SEC-01                                |
| A payment is waiting while its counter employee is deactivated     | Whichever reaches the server first counts. After the deactivation, the payment gets `403` and isn't recorded.                           | Settled in SEC-01                                |
| The reply to a change is lost                                      | The page says "Outcome unknown" and offers "Check again", which sends the same request once more. It can only count once.               | Settled in WEB-02                                |
| The reply with a link is lost                                      | The owner makes a new link, which ends the lost one.                                                                                    | Settled at approval                              |
| The link has been used, has expired or was replaced                | The page says that the link no longer works and to ask the owner for a new one.                                                         | Settled at approval                              |
| Someone else is signed in on the computer where the link is opened | Their session stays as it is. The page doesn't use it.                                                                                  | Settled at approval                              |
| How long a link stays valid                                        | 24 hours.                                                                                                                               | Settled at approval                              |
| A link for someone deactivated                                     | `409 STAFF_CHANGED`. The page doesn't offer it.                                                                                         | Settled at approval                              |
| A link is used at the moment its person is deactivated             | Whichever comes first counts. After the deactivation, the link is refused.                                                              | Settled in SEC-01                                |

## Acceptance tests

Checks:

- **API:** `apps/backend/test/staff.e2e-spec.ts`, `staff-passwords.e2e-spec.ts` and `staff-races.e2e-spec.ts`, and `auth.e2e-spec.ts` for the closed endpoints
- **Page:** `apps/frontend/src/components/staff/staff.spec.tsx` and `apps/frontend/src/components/account/set-password.spec.tsx`
- **Browser:** manual steps against production builds of both apps, recorded with browser and OS

| ID  | Given                                                             | When                                                                                                             | Then                                                                                                                                      | Verification             |
| --- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| A1  | A shop with an owner                                              | The owner adds "Dewi" as counter and processing staff, makes a link, and Dewi opens it and chooses a password    | Dewi can sign in and take in, process, charge and hand over an order at the shop. The history shows "Dewi"                                | Pass: API, Page, Browser |
| A2  | The staff page                                                    | The owner opens it                                                                                               | It lists each person of this shop only, with roles, whether they are active, and "No password yet" for someone without one                | Pass: API, Page          |
| A3  | A counter employee                                                | The owner takes the counter role away and gives the processing role                                              | Their next payment gets `403`, and they can start a service, without signing in again                                                     | Pass: API, Page          |
| A4  | An employee with an open session                                  | The owner deactivates them, and later reactivates them                                                           | Their session gets `401` at once. Signing in again gives no shop access until the reactivation. The old session still gets `401` after it | Pass: API, Page, Browser |
| A5  | A person without a password, or with a forgotten one              | The owner makes a link twice, and the person uses the first, then the second, then the second again              | Only the second works, and once. A chosen password ends their other sessions                                                              | Pass: API, Page          |
| A6  | A link that is 24 hours old, or that of someone deactivated since | It is used                                                                                                       | It is refused, and the page says to ask for a new one                                                                                     | Pass: API, Page          |
| A7  | The database                                                      | A link has been made                                                                                             | Neither the token nor the address with it is in any table or in the backend's log                                                         | Pass: API, Browser       |
| A8  | Counter staff, processing staff and a session without context     | Each uses every endpoint of this spec                                                                            | Every response is `403 FORBIDDEN`. An expired session gets `401 UNAUTHORIZED`. Nothing changes. The page offers them no Staff link        | Pass: API, Page          |
| A9  | A `remote` owner                                                  | They list, add, change and make a link                                                                           | All succeed                                                                                                                               | Pass: API, Page          |
| A10 | Shops A and B, also of the same provider                          | The owner of A changes a person of B or makes them a link                                                        | API returns `404 NOT_FOUND`. The person of B is unchanged                                                                                 | Pass: API                |
| A11 | An owner                                                          | They change their own access, or make a link for themselves                                                      | The page offers neither. API returns `409 OWN_ACCESS`                                                                                     | Pass: API, Page          |
| A12 | Two owners                                                        | Each takes the other's owner role away at the same moment, 20 times over                                         | Each time exactly one succeeds, and the shop keeps an active owner                                                                        | Pass: API                |
| A13 | A counter employee and an unpaid ticket                           | The payment and the deactivation are sent at the same moment, 20 times over                                      | Either the payment comes first, or there is none. No payment is recorded after the deactivation                                           | Pass: API                |
| A14 | An email address in use, here or at another shop                  | It is added, also in other letter case and twice at the same moment from two shops                               | API returns `409 EMAIL_TAKEN`. One account and one membership exist for it                                                                | Pass: API, Page          |
| A15 | The same addition                                                 | It is sent twice at the same moment, then once with other content                                                | One person. The repeat gets `201`, the changed content `409 ACTION_CONTENT_MISMATCH`                                                      | Pass: API                |
| A16 | Two pages opened at the same revision                             | Both change the person's access                                                                                  | The second gets `409 STAFF_CHANGED`, and the page shows the person as they are now                                                        | Pass: API, Page          |
| A17 | A person                                                          | A change has no role, an unknown role, no difference, or an addition has no name or no valid email address       | API returns `400`, the page explains what is wrong, and nothing changes                                                                   | Pass: API, Page          |
| A18 | One owner's open page                                             | Someone else signs in, and a change is sent from the first page                                                  | API returns `409 SESSION_CHANGED`, and nothing changes                                                                                    | Pass: API                |
| A19 | Anyone, signed in or not                                          | They sign up, change a name or email address, delete an account, or ask for a password reset through Better Auth | Every request is refused, and nothing changes                                                                                             | Pass: API                |
| A20 | An addition that fails after the account was made                 | The owner adds the same address again                                                                            | Nothing was left behind, and the new addition succeeds                                                                                    | Pass: API                |
| A21 | The reply to an addition is lost                                  | The owner presses "Check again"                                                                                  | The page shows the person once                                                                                                            | Pass: Page, Browser      |
| A22 | An empty database with the tables                                 | The operator runs `shop:create`, opens the link, and signs in                                                    | The shop has one owner, who can sign in. An address in use, an unknown time zone or a missing option creates nothing                      | Pass: API, Browser       |
| A23 | An only owner with a forgotten password, and a counter employee   | The operator runs `shop:owner-link` for each                                                                     | The owner gets a working link. The employee is refused                                                                                    | Pass: API                |
| A24 | The staff and password pages                                      | A person is added, changed and deactivated, and a password chosen, using only the keyboard                       | Focus is always visible, never lost, and results are announced. Deactivating asks for confirmation first                                  | Pass: Page, Browser      |

## Verification and changes

- Repository instructions and test runner: [AGENTS.md](../AGENTS.md), [backend guide](../apps/backend/AGENTS.md) and [frontend guide](../apps/frontend/AGENTS.md). Use the `add-backend-feature`, `add-api-query`, `add-form` and `handling-failures` skills.
  - `bun run lint:fix`
  - `bunx turbo run lint format:check check-types test build --ui=stream`
  - `bun run --cwd apps/backend test:e2e` (needs PostgreSQL)
  - `scripts/smoke-backend.sh` against the production image, which used public sign-up until now
- Evidence for review, 26 December 2026. A1 to A24 **pass**, as marked in the table. All tests of specs 001 to 008 still pass.
  - Browser checks ran in Chrome on Linux (WSL2) against production builds of both apps, with the owner, a new employee and the owner of a new shop in separate browsers, a temporary copy of the trial database and the reply-dropping proxy.
  - In A7, neither the token nor the chosen password was in the logs of the backend, frontend server or proxy, nor the token in a dump of the database.
  - In A13, both orders occurred among the 20 rounds.
  - The migration was first tried on a copy of the trial database. Its 6 memberships, 13 tickets and 17 sessions were still there, and the schema had no drift.
  - The production image created a shop with `shop:create`, and its owner chose a password and signed in (`scripts/smoke-backend.sh`).
  - 104 defects were planted, one at a time. The tests missed 10 at first. Stricter tests now catch 6 of them. 2 showed that a check was superfluous, so it was removed. The other 2 make no difference that a test can see: the database already returns roles in order, and a link can't be requested while offline anyway.
  - An independent review found no way around the access rules or the closed endpoints. It found two defects, now fixed with tests: a deactivation and a password link used at the same moment could block each other, so that one of them failed, and the page showed an ended link again after someone was deactivated and reactivated.
  - Not checked: a screen reader, and browsers other than Chrome.
- When expected behavior changes, update the affected criterion and its check in the same review.

## Further notes

- **Where the token travels.** It is in the part of the address after `#`, which browsers don't send to any server, so it can't end up in a server or proxy log.
- **Why the owner's page sends the whole access.** Roles and activity change together under one revision, so two owners can't end up with a mix that neither of them chose.
- **One transaction.** Better Auth writes its own tables inside the transaction that also saves the membership and history, so an account, its access and its sessions always change together.
