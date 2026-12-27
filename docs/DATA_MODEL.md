# Laundy | Data model

**v0.1 · 25 December 2026 · Engineering draft**

[PRD v0.6](PRD.md) governs business rules. [Architecture v0.1](../ARCHITECTURE.md) defines the proposed system boundaries. This document proposes logical records and constraints for review. Names, types and indexes are design choices. No database migration or device test has run.

**Core rule.** A ticket has one identity across the shop. Each replica may know different facts about it. A phone can have a valid local payment while the dashboard still shows Unpaid. Preserve the payment, its origin and its delivery state separately.

## 1. Relationships and keys

```mermaid
erDiagram
    PROVIDER ||--o{ SHOP : owns
    SHOP ||--o{ MEMBERSHIP : authorises
    ACCOUNT ||--o{ MEMBERSHIP : holds
    SHOP ||--o{ ENROLMENT : registers
    SHOP ||--o{ SHIFT : schedules
    SHIFT ||--o{ ASSIGNMENT : records
    SHOP ||--o{ TICKET : receives
    TICKET ||--|{ LINE : contains
    SERVICE ||--o{ RATE : prices
    RATE ||--o{ LINE : quoted_at
    TICKET ||--o| PAYMENT : settles
    TICKET ||--o| COLLECTION : releases
    TICKET ||--o{ HOLD : blocks
    TICKET o|--o{ ACTION : concerns
    ACTION ||--o{ RECEIPT : reaches
```

The diagram shows core relationships. The tables below add operational records. One branch per provider in the pilot. Zero enrolled phones is valid.

- **Scope.** Every shop record carries provider and shop IDs. Include both in unique keys and foreign keys to shop records, including actor membership, rates and delivery lookups. All uniqueness below is per shop unless stated otherwise. Derive scope from the authenticated session or verified enrolment. Reject mismatched references.
- **Identity.** Generate stable UUIDs before offline creation. Preserve IDs on forwarding, retry and restore. Use native UUIDs in PostgreSQL and canonical UUID text in SQLite. Never merge customers by name or phone.
- **Time.** Store instants in UTC at millisecond precision, using timezone-aware timestamps centrally and epoch milliseconds locally. Keep the shop time zone and intake zone for display. Preserve event time separately from server receipt. Use revisions and dependencies for ordering.
- **Integrity.** Require listed fields unless marked optional or conditional. Enforce foreign keys on every SQLite connection. Use checked integers for IDR, quantities and sequence numbers. Reject overflow. Never cascade deletion from an account, device or service into ticket history.

## 2. Storage responsibilities

| Record family                 | PostgreSQL through NestJS                            | SQLite through Drift                                                |
| ----------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------- |
| Accounts, roles and enrolment | Authoritative identities, sessions and revocations   | Minimum shop identity, permission snapshot and grant references     |
| Rates and assignments         | Owner-approved versions, grants and transfer history | Last confirmed rates, applicable grants and durable release records |
| Tickets and actions           | Reconciled shop history and confirmed views          | Authorised working set, local changes and received peer records     |
| Delivery                      | Submission outcomes, ordered shop feed and coverage  | Pending uploads, peer receipts, gaps and server checkpoint          |
| Reporting                     | Owner view from confirmed records                    | Local view with explicit delivery and conflict indicators           |

Photos of payments are JPEG files in an S3 object storage, outside PostgreSQL. A photo is stored before its payment, so a recorded payment never names a photo that wasn't stored. Only the backend reaches that storage.

The connection between a shop's number and WhatsApp, and the chats on that number, are in GOWA's own volume. PostgreSQL only has which messages are due and which were sent. That volume isn't in the backups, so after a loss the owner connects the number again.

The browser uses the API only. It may keep an opaque pending action ID for recovery. Never queue browser writes offline. No phone, enrolment or SQLite row is required for web intake. Private keys belong in protected device storage. Keep only key references in application records.

## 3. Access and authority

**WEB-01 · AND-01 · SEC-01 · SEC-02 · AUTH-01 · AUTH-02**

| Record                              | Fields and constraints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Provider, Shop                      | Provider ID, shop ID, time zone, language (English or Indonesian, at first Indonesian), operating mode (web, mobile, hybrid), current generation and optional active assignment ID. A null assignment blocks sensitive actions.                                                                                                                                                                                                                                                                          |
| Account, Membership, MembershipRole | Global account ID linked to the identity service. One membership per account and shop with active flag and permission revision. It also has the language that the person chose before the shop had one, which nothing uses any more. Unique membership and role pairs allow combined counter and processing roles. Owner alone grants no counter rights. Every change by an owner or the operator adds a StaffChange with the roles and activity after it, its author and session, and is never changed. |
| Session                             | Session ID, membership, context (remote dashboard, shop browser, mobile), sign-in time, expiry, optional revocation and mobile enrolment. On the web, the context isn't stored. It follows from the shop computer the person signed in on, or from a second factor. Record both with the session. Retain an audit reference independent of session secrets.                                                                                                                                              |
| ShopComputer                        | Shop scope, name, hash of the key that its browser keeps in a cookie, who registered it, when and in which session, and the same for its removal. A removed computer never works again.                                                                                                                                                                                                                                                                                                                  |
| Enrolment, OfflineGrant             | Enrolment ID, device key reference, unique origin prefix, status and optional revocation. Grant binds membership, enrolment, permission revision, last online sign-in and expiry exactly 12 hours later. Lock at expiry or uncertain elapsed time. Peer contact never extends access.                                                                                                                                                                                                                    |
| Shift, ShiftDevice                  | Shift ID, opening and optional closing time. One expected-device row per active enrolment and shift with joined and optional departure times. Web-only shifts expect none.                                                                                                                                                                                                                                                                                                                               |
| Assignment                          | Shift, generation, kind (server or phone), enrolment required only for phone, owner approval reference, activation and optional release time. Unique generation. At most one active assignment across all shifts of a shop.                                                                                                                                                                                                                                                                              |
| Transfer                            | Transfer ID, source generation, intended mode and destination, approving owner, approval time, release evidence, final source position, reconciliation outcome and resulting generation. Later fields remain empty until their steps complete.                                                                                                                                                                                                                                                           |

**Authority is a shop-wide constraint.** Lock the shop assignment when accepting a sensitive online action or switching grants. On the designated phone check current grant, membership, ticket and any hold in the same local transaction. Persist release and final position before acknowledging release. Do not issue the next generation until the old authority is disabled, required owner approval and release are recorded, and gaps are reconciled. If the old phone is lost, pause payment and pickup. Restart, stale heartbeat and login expiry cannot promote another device.

Mobile-only designation is confirmed. Server authority for web-only shops and phone authority for hybrid shops remain proposed. A unique database key alone cannot prevent two disconnected writers from physically releasing laundry.

## 4. Rates, tickets and fulfilment

**IN-01 · RATE-01 · PROMO-01 · FLOW-01 · LATE-01 · PAY-01 · OUT-01 · EXC-01 · PICK-01 · DELIV-01**

| Record                        | Fields and constraints                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Service, RateList, Rate       | Stable service ID, label and unit. Each immutable list has a version, owner and effective time. Unique rate per list and service with integer IDR per kg or piece. Retain historical versions and local last-confirmed time.                                                                                                                                                                                     |
| ShopDetails                   | Address, phone number and terms for the nota, each optional. Every change adds a version with its owner, session, action and time, unique per shop. The highest version counts. Older ones stay unchanged.                                                                                                                                                                                                       |
| Ticket                        | ID, unique nonblank reference, customer name, optional phone as text, intake time, original and current promise, zone, intake action, revision, total IDR and conditional ready or cancellation time. One or more lines at commit. No customer account required. Whether the customer agreed to WhatsApp messages, by default no.                                                                                |
| Line                          | ID, ticket, service and rate references, quoted label, unit, quantity, unit price, rounded amount, progress, revision and conditional completion time. Preserve quoted values even after a catalogue edit.                                                                                                                                                                                                       |
| Payment                       | Ticket ID as unique key, unique action ID, full ticket amount, actor, time, assignment generation and originating session or enrolment. Absence means unpaid in that view. Method (cash, transfer or QRIS), empty only if nobody was asked. For transfer and QRIS either a photo, as its key in the object storage and its SHA-256, or the reason why there is none. No partial payments or payment credentials. |
| Collection                    | Ticket ID as unique key referencing the same ticket's payment, unique action ID, actor, time, assignment generation and originating session or enrolment. Applies to every line together.                                                                                                                                                                                                                        |
| Hold                          | ID, ticket, type (lost ticket, dispute, conflict), opening action, reason and optional owner resolution action, evidence reference and resolution time. Multiple holds may coexist.                                                                                                                                                                                                                              |
| Cancellation                  | Ticket ID as unique key, unique action ID, reason, actor and time. How the money went back (cash or transfer), exactly when the ticket had a payment. It is always the full amount of that payment, which stays unchanged.                                                                                                                                                                                       |
| Message                       | Ticket, kind (received, ready or paid) and phone number together as unique key. When to try next, how often it was tried, until when it is still news, and either when it was sent or why it can't be. The shop has a time since when it sends messages, or none.                                                                                                                                                |
| Promo, PromoService           | Name, percentage or amount, optional minimum, first and last day, and the services it applies to, or none for the whole order. Owner, session, action and time. Only its end is ever added.                                                                                                                                                                                                                      |
| DeliverySettings, DeliveryFee | Whether the shop offers home delivery and home pickup, and its named fees in integer IDR, 0 for free. Every change adds a version, like ShopDetails. A fee never changes.                                                                                                                                                                                                                                        |
| Pickup, PickupChange          | Request to fetch laundry: number, name, phone, address, note, agreed time, state (requested, at the shop, ordered, cancelled), revision and conditional end. Every action adds a PickupChange with the values after it or the reason, its author and session.                                                                                                                                                    |
| DeliveryChange                | Ticket, action and revision. Address, note, planned time, fee and total, each before and after, and how staff made sure that the new address came from the customer.                                                                                                                                                                                                                                             |
| DeliveryTrip                  | Ticket, departure action and who took it, optionally as a membership. Conditional result (delivered or brought back) with its action, who received it or why it came back.                                                                                                                                                                                                                                       |

**Discount, fee and delivery on a ticket.** A ticket keeps its promo and discount, at most one fee, and the request that it was fetched for, which is unique per ticket. Planned time and address are set together or not at all. It is out exactly while one trip has no result. Total = lines − discount + fee, and stays above zero.

**Reference allocation.** Reserve distinct prefixes for server and enrolled device origins. Allocate the next counter with the ticket in one transaction. Home pickup requests have their own counter with the prefix J. Never recycle a cancelled reference or restore a counter backwards. On uncertain restore, block new allocation under that prefix until reconciled. Quarantine collisions for review.

**Pricing.** Store weight in hundredths of a kilogram and pieces as whole counts. Validate positive quantities before conversion. For weight, add 50 to quantity times rate and take the integer quotient after division by 100. For pieces multiply directly. Sum rounded lines with no minimum. Example: 0.01 kg at Rp7,050/kg yields Rp71. Preserve an offline quote at Rp54,000 even if the current list yields Rp57,000. Block unknown rates.

**State and history.** Lines move from Received to In progress to Ready. Derive ticket progress from all lines. Processing staff may reopen a Ready line with a reason until collection, which clears the ticket's ready time. Record the latest final completion instant as the ready time and keep earlier ones in the history. An active unfinished ticket is late only when current time exceeds its promise. Ready tickets await pickup regardless of payment. Cancelled and collected tickets leave both lists. Count tickets before joining lines.

**Transaction checks.** Create header and lines together. Validate total and line count before commit. Only the owner at the shop may correct an unpaid, uncollected ticket, with a reason and retained before/after values. Counter staff or the owner at the shop may cancel an uncollected ticket with a reason, and only the owner during a hold. Cancelling a paid ticket also needs how the money went back. A payment at intake commits together with its ticket, under the action of the intake. Payment can precede readiness. Collection requires counter rights, current authority, verified identity of the ticket, full payment, all lines ready and no unresolved hold. Independent proof and owner review are required for lost tickets. An owner resolution alone cannot collect. Reject repeated handover even after restart.

## 5. Change history and delivery

**WEB-02 · MIX-01 · OFF-01 · OFF-02 · AND-02 · SYNC-01**

| Record          | Key and meaning                                                                                                                                                                                                                                                                                                               |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Action          | Unique action ID and unique origin plus sequence. Record actor, session or grant, origin, event time, kind, schema version, content, affected IDs, expected revisions, dependencies and authority generation where relevant. Capture reasons and prior values for sensitive edits. Web origins use server-assigned sequences. |
| Receipt         | Unique action and receiver. Store durable receipt time separately from application outcome. Peer receipt never implies server confirmation.                                                                                                                                                                                   |
| Outcome         | Unique action and evaluating replica. Pending, applied, held or rejected with reason and result reference. Preserve decisions in history. Server outcome drives the confirmed view.                                                                                                                                           |
| PendingDelivery | Unique action and destination, retry state and last attempt. Retain unresolved uploads across restart. Stop transport retries on durable receipt while tracking held work separately.                                                                                                                                         |
| Checkpoint, Gap | Per receiver and origin, highest contiguous durable sequence plus missing ranges. Separate per-device cursor for the ordered server feed. Never cross unaccounted gaps.                                                                                                                                                       |
| ShopFeed        | Unique committed shop position, action ID and outcome or resolution. Allocate positions in commit order under a shop lock. Never use a device timestamp as a cursor.                                                                                                                                                          |
| Conflict        | Ticket, competing action IDs, reason, hold and optional owner resolution action. Retain both histories.                                                                                                                                                                                                                       |

**Atomic writes.** A phone saves the action, local effect and delivery obligations together. A receiver commits receipt, outcome, checkpoint and any applied change before acknowledgement. NestJS commits the accepted effect, durable result and feed entry together. A replay with identical identity and content returns the stored result after authorisation. Reject altered content under the same ID. Distinct IDs racing for one ticket still face the payment and collection uniqueness constraints.

**Reconciliation example.** Phone B finishes a line offline. A saves B's action and acknowledges receipt. Both later upload it. PostgreSQL applies one change under B's original ID. If the ticket creation is missing, hold the update and request its dependency. If a cancellation conflicts, retain both actions and block release. A delayed Ready event cannot reopen a collected ticket. A lost browser reply requires an outcome lookup before retry or handover.

## 6. Read paths, protection and checks

**OWNER-01 · USE-01 · REC-01**

- Index scoped ticket reference, customer name and optional phone for lookup. Index active tickets by promise, ready tickets by completion time, lines by ticket, unresolved holds by ticket and pending deliveries by destination. Search phone numbers by their digits, with a leading 62 stored as 0, and keep the number as typed for display. Customers who have been here before are found in the same tickets, without a record of their own: one per name and number, or per name without a number, as on the newest ticket. Validate query costs against actual shop volumes.
- Keep server-observed last contact, last confirmed sync and outstanding gaps per expected shift device. Check every minute. At 119 seconds without contact no timeout warning is due. At 120 seconds warn even if another phone reports. Known gaps warn immediately. A web-only shop expects zero phones. Keep dashboard refresh time separate and label stale information in text.
- Restrict phone data to authorised work. Clear browser views on logout. Exclude personal data from discovery and diagnostics. Protect local records, transport and backups. Preserve audit references under an agreed retention policy. Avoid copying customer details into retry logs.
- Restore into isolation. Compare ticket and line totals, payments, collections, action positions and assignments with surviving devices. Preserve unsent changes during rebuild. Freeze sensitive actions until gaps and authority are verified. Identify unrecoverable phone-only data explicitly.

| Planned check                                      | Expected evidence                                                                    |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Cross-shop line, membership or action lookup       | Foreign reference or access rejected                                                 |
| Two browser tabs collect one paid ready ticket     | One collection and one physical release instruction                                  |
| Restart after local save, before receipt           | Same reference and action survive. One eventual effect                               |
| Both apps open on isolated shop Wi-Fi              | Each change visible on the other phone within 5 seconds inclusive in both directions |
| Clock rollback, expired grant or replayed transfer | No extended access or second authority                                               |
| Rebuild after a missing payment response           | Confirmed history reconciled before any retry                                        |

**Open before implementation of affected rules.** Confirm AUTH-02, first assignment and lost-device recovery, at-shop verification, corrected-weight pricing, acceptable lost-ticket evidence, dispute clearance, shift membership, time zone and promise changes. Set retention, backup frequency, acceptable loss and recovery time before real records. The physical trial and all database checks remain unverified.
