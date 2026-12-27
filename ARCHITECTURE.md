# Laundy | Architecture

**v0.1 · 25 December 2026 · Engineering draft against [PRD v0.6](docs/PRD.md)**

A shop can run from one connected browser with zero phones. Android phones can also run the shop without a computer and exchange orders during an internet outage. In a hybrid shop the browser sees only changes confirmed by the backend.

**Decision status.** The two apps, shared backend, three shop setups and technology baseline are confirmed for planning. The mechanisms below are proposed unless identified as confirmed PRD rules. AUTH-02 still needs owner approval. No prototype, integration, device test or production rollout is evidenced here.

## 1. System boundaries

```mermaid
flowchart TB
  subgraph Web["One TanStack Start web app"]
    S[At-shop staff session]
    O[Owner dashboard]
  end
  subgraph Shop["Optional Android devices"]
    A["Flutter A · local SQLite"]
    B["Flutter B · local SQLite"]
    A <-->|Authenticated TLS on shop Wi-Fi| B
  end
  S -->|HTTPS| N[NestJS]
  O -->|HTTPS| N
  A <-->|HTTPS when online| N
  B <-->|HTTPS when online| N
  N --> P[(PostgreSQL)]
  N --> V[(Versity S3 Gateway)]
  N -.->|Optional| W[GOWA] -.-> X((WhatsApp))
```

| Component                            | Responsibility and limit                                                                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Web staff workspace · WEB-01, WEB-02 | Ticket search, intake, service updates and permitted transactions. No offline submissions or direct phone connection.                                                          |
| Owner workspace · OWNER-01           | Monitor orders, manage staff and rates, approve transfers. Remote ticket, payment and collection writes are denied by the API, including for owners.                           |
| Flutter Android · AND-01             | Riverpod presents state from Drift over SQLite. Persist local work independently of the interface. Personal enrolled phones only. iOS deferred.                                |
| NestJS                               | One deployable service with separate access, shop configuration, rate, ticket, authority, sync and reporting modules. Both clients use the same online rules.                  |
| PostgreSQL                           | Durable online history, current ticket views, rate versions, authority assignments, retry outcomes and per-shop change positions. Only the backend holds database credentials. |
| Versity S3 Gateway                   | Photos of payments, as files on the server's disk. Speaks the S3 protocol, so another S3 service can replace it. Only the backend holds its keys and passes photos on.         |
| GOWA · MSG-01                        | Optional. Sends WhatsApp messages from each shop's own number, as one device per shop. Unofficial, so WhatsApp may ban a number. Only the backend reaches it.                  |

### Stack rationale

Use the [reviewed monorepo revision](https://github.com/MuslimMujahid/tanstack-start-nestjs-monorepo-boilerplate/tree/a1f121d490c5f1a75834d47c395651f5b2346ef8) for web and API as the design reference. The initial checkout uses the newer template revision recorded in README.md. Evaluate its Prisma schema and Better Auth integration against transaction isolation, browser sessions and mobile sign-in before adopting them. Keep Flutter independently buildable. Share documented contracts and test cases across Dart and TypeScript.

Flutter preserves a future iOS option. Native Kotlin would simplify direct Android integration but require separate iOS interface work. Bonsoir discovery and Dart secure sockets still require device testing. A backend-only sync service cannot meet OFF-01. PostgreSQL behind NestJS keeps provider isolation and transaction checks in one online service. Supabase is excluded. Hosting, operating costs and capacity remain open. No broker or permanent shop server is assumed.

## 2. Who may commit a change

**Confirmed.** A counter employee can create a ticket. Processing permission allows line updates. A combined role grants both. Only the owner sets rates. Owner corrections require an at-shop context, reason, unpaid status and no collection. Counter staff and the owner may cancel at the shop with a reason before collection. A paid order also needs how the money went back, and only the owner may cancel during a hold. Always check person, provider, shop, session purpose and current authority at execution. A hidden button is insufficient.

| Setup       | Intake and progress                    | Payment and collection                          | If disconnected                                                           |
| ----------- | -------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------- |
| Web only    | Server commits                         | Server validates each counter action, proposed  | Stop browser writes and resolve unknown outcomes                          |
| Mobile only | Phones commit locally                  | Designated counter phone even online, confirmed | Continue within SEC-02 if the ticket is verifiable                        |
| Hybrid      | Browser through server, phones locally | Designated phone only, proposed                 | Browser stops if offline. Phones continue locally. No automatic takeover. |

**AUTH-01 / AUTH-02.** Keep one shop assignment with a monotonically increasing generation number. A generation identifies a particular grant of both payment and collection rights. A device's eligibility never substitutes for staff permission. In phone-authority modes, route corrections, cancellations, dispute holds and clearances through that same device to prevent an unseen remote change invalidating an offline release. Staff must escalate uncertainty and pause handover. An offline phone cannot discover a newly reported remote dispute by itself.

### Transfer or mode change

1. Record owner approval for a specific source assignment, destination and transfer ID. The server blocks new competing grants. A pending request leaves the old phone potentially active until it actually releases.
2. For web authority, lock the assignment against concurrent transactions, finish earlier commits and disable old permissions. For phone authority, require the old phone to stop sensitive actions and durably record release and its final change position before acknowledging release. Restart must preserve that state.
3. Reconcile all outstanding relevant changes through that position and resolve holds. If release or reconciliation cannot be proved, keep the replacement blocked. A lost or broken phone pauses shop payment and pickup. A timeout, heartbeat loss or expired login cannot establish safety.
4. Atomically close the old assignment and issue a new generation online. The destination must receive the grant before acting. Repeating a transfer returns its recorded outcome. Reject stale grants and delayed new commands. Preserve duplicate historical receipts for audit without applying them again.

**Residual risk.** A server generation check cannot disable an offline copy of a grant. Validate durable release against reinstall, restoration and device copying. Never restore authority from a backup alone. Initial assignment and exceptional recovery remain open. No forced replacement path is approved.

## 3. Ticket rules shared by both clients

| Requirement      | Invariant                                                                                                                                                                                                                                                                                                                                      |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| IN-01            | Generate a stable internal ticket ID and a human reference unique within the shop. Proposed offline references use provisioned device prefixes and durable counters. Never reuse a cancelled reference. Quarantine collisions. Name and promise required, phone optional.                                                                      |
| RATE-01          | Store the rate version, quantity, unit and amount per line. Use integer hundredths of kg or whole pieces and integer IDR rates. Reject invalid precision, zero and negative quantities. Round half up once per line, then sum without a minimum. Offline intake shows the last known rate age and blocks unknown rates. Never reprice on sync. |
| FLOW-01, LATE-01 | Derive Ready from every line being finished. Preserve actual completion and the original promise. Compare active unfinished tickets strictly after the promise in shop time. Count once. Separate ready, uncollected tickets from overdue work.                                                                                                |
| PAY-01, OUT-01   | Record full external payment once at intake or pickup with actor, device or browser session and time. Record the method, and for transfer or QRIS a photo or the reason why there is none. Require a verified active ticket, all lines ready, full payment, valid authority and no unresolved hold for one whole-ticket collection.            |
| EXC-01           | Preserve before and after values, owner and reason. Hold lost tickets pending independent proof and owner review. A name alone fails. Paid disputes block release. A cancelled order that was paid records how its full amount went back. Any other refund is excluded.                                                                        |

Use common test fixtures including Rp54,000 before and Rp57,000 after the example rate change, and Rp71 for 0.01 kg at Rp7,050/kg. Validate web quotes against the submitted rate version. If stale, ask staff to confirm the revised quote before saving. Honour valid offline snapshots on upload.

**Total · PROMO-01, DELIV-01.** The same functions on the server make every total: the lines, minus the discount of at most one promo, plus at most one fee for home pickup, home delivery or both. Intake, corrections and a changed delivery all use them. A ticket refers to the promo and the fee from its own day, which never change, so a promo that ends or a fee that changes later doesn't touch its total.

**Home delivery · DELIV-01.** An order leaves only under the conditions of OUT-01, and delivering it writes the same single collection that a handover at the counter does. The two can therefore never both succeed. While it is out, it can be put on hold, but every other change is refused. Only staff say how a trip ended, never a timeout.

**Home pickup · PICK-01.** A request is its own record, not a ticket without a weight. Nothing that counts or lists orders can therefore include one by mistake. Making the ticket and ending the request happen in one transaction, and a unique key allows one ticket per request.

**Customer messages · MSG-01.** The change that a message is about also saves the message, in the same transaction. The backend sends it afterwards, one at a time, and first checks that it is still true. A ticket therefore never waits for WhatsApp. Every attempt has the same idempotency key, made from the ticket, the kind of message and the number, so a lost reply can't cause a second message. News that is too old isn't sent, and staff see that they have to call instead.

## 4. Delivery and reconciliation

### Browser requests · WEB-02

Assign a stable action ID before submission. In one PostgreSQL transaction check membership, session, authority and expected ticket revision, apply the change, append history and store the result. Serialize competing changes to the same assignment and ticket. Enforce one payment and one collection per ticket even for different IDs. Return success only after commit.

If the reply is lost, show **Outcome unknown**. Retain an opaque lookup ID across reload without storing customer details or queued writes. After sign-in, query the same shop's action history. Only retry the original intent with the original ID. Reusing an ID with changed content fails. If the ID is unavailable, reconcile by ticket and history before further action. Never repeat physical release on the strength of a retry response.

### Phone delivery · OFF-01, OFF-02, AND-02, SYNC-01

1. **Save.** One SQLite transaction writes the change, local ticket view and pending delivery record. A failed transaction shows no save. Each change carries a unique ID, provider and shop, ticket and line IDs as relevant, origin device and sequence, actor, action, dependencies, local time and applicable rate or authority version.
2. **Find and verify.** Bonsoir advertises an opaque service on local Wi-Fi. Either phone can listen with SecureServerSocket. Use SecureSocket with mutual certificate verification against enrolled identities. Discovery alone grants no access. Reject unknown or wrong-shop peers before sharing ticket data.
3. **Exchange.** Compare contiguous received positions per origin, request gaps and resend missing changes in both directions. Keep the original ID and authenticated origin evidence when forwarding. Validate scope and actor rights. Acknowledge only durable receipt. Distinguish stored, applied and held changes. An interrupted sender retries after reconnect or restart.
4. **Reconcile online.** Push pending changes to NestJS and pull confirmed changes after the last durable shop position. Preserve original IDs across direct and relayed uploads. Commit each applied batch with its checkpoint. Advance only over accounted-for entries. A peer receipt never clears pending server delivery. Distinguish local save, peer receipt, server confirmation and conflict in status text.
5. **Recover.** Permission denial, router isolation and screen lock may interrupt delivery. Show pending work and resume on permission restoration, reconnect or reopen. Do not assume continuous background operation. Rebuild from a confirmed snapshot plus unsent local changes if a checkpoint is unusable. Never discard pending history during a refresh.

| Incoming situation                                                             | Required outcome                                                                                                   |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Same change via Wi-Fi and backend                                              | Return prior outcome once verified. No second effect.                                                              |
| Progress on different lines                                                    | Apply compatible changes independently and recompute readiness.                                                    |
| Missing prerequisite or sequence gap                                           | Hold dependent changes, request missing history and block uncertain release.                                       |
| Older Ready after collection                                                   | Preserve terminal state and retain audit evidence.                                                                 |
| Cancellation versus completion, incompatible corrections or disputed authority | Preserve both histories, suspend release and require owner review at the shop. Never choose by device clock alone. |

**Hybrid example · MIX-01.** The browser saves a mixed ticket. Phone B downloads it, loses internet and finishes a line. Phone A receives the update locally. The browser retains its last confirmed view. Either phone can relay B's change after reconnect. The second upload has no additional effect. Until the phone has the required ticket history it cannot safely release the order.

## 5. Security, visibility and recovery

- **SEC-01 · Isolation.** Derive provider and shop scope from authenticated membership. Enforce scope in queries, relationships, sync batches and action lookups. Use HTTPS, protected browser cookies and request forgery protection. Clear shared-browser data at sign-out and prevent sensitive page caching. Require fresh authentication for a different employee. A second factor for remote owners is proposed.
- **SEC-02 · Personal phones.** Bind enrolment to device-held keys. Protect the local database and exclude sensitive files from uncontrolled backups. Proposed offline access uses a server-issued, device-bound grant carrying role and shop. Enforce the confirmed 12-hour limit from the last successful online sign-in. Peer traffic and restart never renew it. If elapsed time cannot be trusted, lock access and preserve pending work. After reauthentication reconcile previously valid actions separately from new actions. Quarantine uncertain evidence. Revocation cannot reach a disconnected device immediately.
- **OWNER-01 · Coverage.** Read the reconciled server view with last successful refresh and per-active-phone contact times. Check each expected phone every minute. Warn at 120 seconds without contact from any one phone, including while others report. Show known delivery gaps immediately. Browser activity cannot reset phone timers. Zero expected phones is valid for web-only shops. If refresh fails mark the view stale. Distinguish no data, no late orders and incomplete coverage. A deadline crossing an old snapshot is unverified.
- **REPORT-01 · Reports.** Calculate them when they are asked for, from the same records as the lists, and store no totals. Money counts on the day it was paid, orders on the day they came in, both on the shop's calendar. No report has a customer's name, number or address.
- **REC-01 · Restore.** Propose separate encrypted daily backups of confirmed records. Restore into an isolated environment, verify shop boundaries, compare ticket totals and action histories, then reconcile phone changes. Freeze sensitive transactions until current authority and any missing payment or pickup history are accounted for. Report gaps. A lost phone's only copy cannot be recovered from the server.
- **USE-01 · Support.** Provide text states, visible keyboard focus, large-text support and a safe next action after failure. Track delivery age, gaps, rejected actions and conflicts by opaque identifiers. Keep names, phone numbers, credentials and ticket contents out of discovery, telemetry and trial reports.

## 6. Verification gates

These are planned checks. No pass is claimed. Use synthetic data. Keep automated evidence separate from observed device behaviour.

| Gate                 | Method                                                                                                                                         | Passing evidence                                                                                                                                             |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Single computer      | Browser walkthrough with zero phones, role changes, reload, network interruption before and after commit, two competing tabs                   | One ticket, one payment and one handover. No stale access, false phone alert or offline write.                                                               |
| Business rules       | Run identical fixtures in Flutter and NestJS, including partial readiness, missing proof, rate changes and exact promise time                  | Matching totals and decisions. No unpaid, partial, disputed or repeated release.                                                                             |
| Local Wi-Fi          | Two enrolled personal Android phones, both apps open, internet and cellular disabled. Exchange in both directions using one measurement clock. | Every local save visible on the other phone within 5 seconds inclusive. Record models, OS, router, permissions and each delay. Internet-only recovery fails. |
| Interrupted delivery | Break local Wi-Fi separately, deny permission, lock, restart and replay. Try an unknown peer.                                                  | Pending work survives, applies once and remains inaccessible to the unknown peer. Record locked behaviour separately.                                        |
| Hybrid and transfer  | Disconnect the authority phone, attempt web payment, simulate release failure, replay old permissions, reconnect both phones out of order      | No concurrent authority. One reconciled result or an explicit hold with both histories.                                                                      |
| Access and reporting | Test other providers, remote owner writes, clock rollback, 11 h 59 min versus 12 h and 119 versus 120 seconds                                  | Access locks at expiry. One missing active phone triggers the warning at the boundary.                                                                       |
| Recovery             | Restore backup with an unsent phone change and an uncertain collection                                                                         | Missing interval identified, no silent overwrite and no automatic grant or repeat release.                                                                   |

The PRD's 30-minute outage exercise and two-minute reconciliation target are proposals. The two-minute **missing-phone warning** is confirmed and independent of reconciliation speed.

## 7. Decisions still needed

| Before                  | Decision or evidence                                                                                                                   |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Browser use at the shop | Supported browsers, trusted at-shop session verification, shared-computer timeout and owner correction procedure                       |
| Live transactions       | Approve AUTH-02, initial assignment, offline grant and release safeguards, emergency recovery, lost-ticket proof and dispute clearance |
| Android distribution    | Actual devices, Android minimum, Wi-Fi compatibility, key protection, private Google Play eligibility and upgrade with pending work    |
| Owner reporting         | Active shift roster, shop time zone and promise edit policy                                                                            |
| Real records            | Backup owner, acceptable loss and downtime, retention, deletion, hosting and budget                                                    |

**Handoff to DATA_MODEL.md.** Specify provider and shop boundaries, memberships, sessions, device enrolments, shift assignments and generations, rate snapshots, tickets and lines, payment and collection uniqueness, holds, action history, delivery checkpoints and coverage timestamps. Preserve the distinction between an action being received and its business effect being accepted.

**Evidence basis.** [PRD v0.6](docs/PRD.md) governs current choices. The earlier stack comparison and Flutter trial brief (kept in the discovery workspace) provide background. The later Flutter and PostgreSQL decisions and five-second threshold supersede earlier recommendations. Relevant component references include [Bonsoir](https://pub.dev/packages/bonsoir), [Dart secure sockets](https://api.dart.dev/dart-io/SecureSocket-class.html), [Drift transactions](https://drift.simonbinder.eu/dart_api/transactions/) and [Android local network protections](https://developer.android.com/privacy-and-security/local-network-permission). These references do not establish end-to-end feasibility.
