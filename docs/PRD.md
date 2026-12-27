# Laundy | Product requirements document

**v0.6 · 25 December 2026 · Web and Android pilot draft**

**Outcome.** A shop can complete an order on one connected computer with no staff phone, on personal Android phones without a computer, or across both. A laundry owner away from the shop can identify orders that missed their promised finish time without calling staff. The shop can keep working together in the Android app while its internet connection is down.

**Next milestone.** Prove the single-computer journey and verify offline sharing independently using §10. Neither trial depends on passing the other. The feasibility review is complete. Physical behaviour remains unverified. A passing trial establishes feasibility for the tested setup only. No prototype, field trial or launch approval is implied by this document.

## 1. How to use this document

This is the single product reference for the pilot. Use the identifiers below in engineering plans and test evidence. When earlier drafts disagree, use v0.6. Preserve unresolved choices as questions.

- **Confirmed** records an answer from discovery. Implementers must preserve it.
- **Proposed** marks a recommended rule, test target or safeguard for review. Do not silently turn it into a fixed shop policy.
- **Open** marks missing information. Stop only the work that depends on it and describe the decision needed.
- **P0** means required for the proposed pilot. **P1** means revisit after pilot evidence. Priority does not convert a proposal into a confirmed decision.

### Changes from v0.5

**Confirmed scope.** Two user-facing apps share one NestJS backend and PostgreSQL database. The TanStack Start web app supports staff operations at the shop and the owner dashboard under separate permissions. The Flutter mobile app supports online and offline work. The owner dashboard is part of the web app.

**Proposed controls.** Server approval for web-only transactions and a designated phone for hybrid transactions need review before live use. The nota is printed through the browser's own print window (NOTA-01). Customer lookup uses ticket details without requiring a customer account. At intake it also suggests customers who have been here before (IN-01).

### Retained decisions

The pilot covers mixed services, prices, totals and manual payment status. The earlier billing exclusion still covers payment processing and accounting. Shop Wi-Fi is available. For phone-only shops, one designated phone handles both payment and collection throughout the shift, including when online. The owner sets prices. A staff member may hold both counter and processing roles. A name and ticket number are required, a phone number is optional.

## 2. Problem, users and first release

The starting workflow uses paper tickets or a handwritten logbook. An owner checking from elsewhere needs staff to relay what is happening unless the shop shares its records. We do not yet know how often owners call, how many tickets are late or how long retrieval takes. Observe the current process before claiming an improvement.

### WEB-01 · Single-computer shop · P0 · Confirmed

With internet access and an authorised shop session, staff can use one browser for intake, customer and ticket lookup, service progress, recording payment and collection. No phone enrolment, mobile app, local peer network or shop server is required. The owner manages rates and staff and monitors overdue work in the same web app. Switching users on the computer must require the next person's own credentials.

**Acceptance.** Start with zero enrolled phones. An owner sets rates, signs out and leaves the counter to a combined-role employee. They create the §4 example, reload, find it by reference, finish each line, record full payment and collect once. The owner sees the updated lists remotely. A processing-only login cannot mark Paid, including by replaying a counter request.

**Confirmed on 26 December 2026, under the project owner's standing agreement to recommended answers.** Only an owner of the shop, there or elsewhere, adds staff, changes their roles and deactivates them. Nobody changes their own access, so a shop always keeps an owner. Everyone chooses their own password with a link that works once, for 24 hours, and that the owner passes on. Laundy sends no email. Deactivating someone signs them out everywhere at once and keeps their name in the history. Whoever runs Laundy creates a shop with its first owner, and makes a link for an owner whom no other owner can help. Nobody can sign up by themselves.

### WEB-02 · Online confirmation and interruption · P0 · Proposed

The browser requires a live server connection for operational changes. Disable submissions when disconnected. Label any remaining view with its last confirmed time. Never queue offline browser writes. If a response is lost after submission, show the outcome as unknown, block repeat handover and check the original action against server history on reconnect. Retry only with the same action identifier. Require explicit confirmation before treating a ticket as saved, paid or collected.

**Acceptance.** Disconnect before intake and verify no saved ticket appears. Drop the response after the server records payment. Reconnect, reload and recover one payment without asking for money again. If collection is uncertain, hold physical release until staff reconcile the record and any prior handover. An expired session requires sign-in again.

### MIX-01 · Hybrid shop · P0 scope · Proposed safeguards

A connected browser and enrolled phones share one shop and ticket history through the backend. A counter employee creates a ticket online. A processing employee opens the same reference on Android, finishes a line and sends the update back. The browser shows the confirmed change after refresh. Phones continue under OFF-01 during outages. The browser cannot participate in local phone sharing or claim to know unsent changes.

**Acceptance.** Disconnect a phone after it receives a web ticket. Finish a line offline. The browser retains the last confirmed state with coverage warnings under OWNER-01. Reconnect and verify one ticket with the updated line. A phone-only ticket cannot be collected from a stale web view. Run competing payment and pickup attempts under AUTH-02.

### AND-01 · Android staff app · P0 · Confirmed

Counter and processing staff use an installed Android app. They must be able to complete intake, service updates, payment and handover on Android phones under the role and device rules in §3. The mobile workflow must work without a browser. iOS support is deferred with no release commitment.

**Acceptance.** In a phone-only shop with two enrolled Android phones, staff complete the mixed-ticket journey in §§4–5 without a computer. During internet loss, both phones exchange changes before reconnection as specified in OFF-01. Payment and collection remain restricted to the designated phone.

**Confirmed.** Mobile staff use enrolled personal Android phones only. Use Flutter and Dart. The owner uses a web dashboard. A computer is optional for phone-only shops.

**Confirmed scope.** One branch, customer drop-off and whole-ticket collection. A provider can operate with phones alone. Where deployed, multiple staff phones must share changes while the internet is down. The owner checks remotely. Laundy is intended for individual providers.

| User             | Job to complete                                                                             | Observable success                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Counter staff    | Identify the customer, quote the order, match physical laundry to a ticket and hand it back | The same reference follows every service and collection happens once                |
| Processing staff | Find an assigned service and update its progress                                            | Other staff can distinguish finished lines from remaining work                      |
| Owner            | Set rates and review late work remotely                                                     | Existing prices remain intact and the owner can tell whether remote data is current |
| Customer         | Leave mixed laundry and collect the complete order                                          | One reference and total cover the agreed work                                       |

**Excluded from this pilot.** Partial collection, deposits, credit, online payment processing, accounting, delivery, multi-branch transfers, customer logins offline browser operations and any requirement for a permanent local server. Separate tickets at intake cover different pickup times. No automatic price changes on existing tickets.

**P1 candidates.** Printing was one, until the project owner asked for a nota on 26 December 2026 (NOTA-01). A paper for the bag followed on 27 December 2026. Direct printing without the browser's print window, and more than one bag per order, are still candidates. Evaluate overdue notifications if owners miss delays despite the list. Do not add paid services as part of the pilot. Customer messages were excluded too, until the project owner asked for them on 26 December 2026 (MSG-01).

## 3. Roles and authority

**Confirmed.** Staff have individual accounts. The counter and processing roles can be combined. The owner controls rates and handles corrections. Counter staff and the owner may cancel an order, because the owner isn't always there. Combining roles never overrides transaction authority. A remote owner session grants no shop transaction rights.

| Action                         | Who may perform it   | Extra condition                                                                                                                |
| ------------------------------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Set a service rate             | Owner                | Existing ticket rates stay fixed                                                                                               |
| Create a ticket                | Counter staff        | Authorised shop browser or enrolled phone                                                                                      |
| Update a service               | Processing staff     | A combined-role employee can do this too                                                                                       |
| Record full payment            | Counter staff        | Current authority under AUTH-01 or AUTH-02                                                                                     |
| Record collection              | Counter staff        | Current authority, all services ready and full payment recorded                                                                |
| Review overdue orders remotely | Owner                | Show how current the data is                                                                                                   |
| Correct an order               | Owner                | At shop only, unpaid and uncollected, reason required                                                                          |
| Cancel an order                | Counter staff, owner | At shop only, uncollected, reason required. If it was paid, how the money went back. Only the owner while the order is on hold |

**Proposed safeguards.** Require both the signed-in person's permission and the current transaction authority at the moment of action. A device alone grants no staff rights. Record the actor, device or browser session, time, old value, new value and reason for sensitive changes. Keep the remote order list read-only. Owner actions never bypass the collection restriction.

**AUTH-01 · P0 · Confirmed.** For an existing designated phone, a transfer requires owner approval and explicit release by the current phone. Block the new phone until both conditions hold. The old phone must stay released after restart. Reject a replayed transfer. No automatic promotion. If a phone is lost or broken, pause payments and pickups until safe. Never interpret a missing heartbeat as a release.

**Proposed recovery.** Owner assigns the initial phone. When release is impossible, keep both actions blocked pending an agreed exceptional recovery procedure. Require evidence that the old authority can no longer operate and reconcile outstanding records. The 12-hour access limit alone does not prove records agree. Test a lost phone offline and a replacement online. Neither an owner click nor a timeout alone may activate the replacement.

### AUTH-02 · One payment and collection authority per shop · P0 · Proposed

| Shop setup  | Who can confirm payment and collection                                                      | Failure behaviour                                             |
| ----------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Web only    | NestJS checks counter permission, shop session and current ticket in one server transaction | No server confirmation means no release                       |
| Mobile only | Counter staff on the designated phone, online or offline under AUTH-01                      | Pause if that phone is unavailable or access expires          |
| Hybrid      | Counter staff on the designated phone even when the browser is online                       | Browser shows the restriction. Never promote it automatically |

The server must reject competing confirmations, including simultaneous requests from two browser tabs. Only one payment and one collection can succeed per ticket. A repeat of the same action returns its original result. A different attempt on a completed action reports the existing record.

**Confirmed on 25 December 2026, for web-only shops.** The server may approve payment and collection as in the table above. A recorded payment or collection can't be undone in Laundy. Since 27 December 2026 there is one exception: cancelling a paid order that wasn't collected records that all of its money was given back (EXC-01). Other mistakes are settled outside Laundy. Mobile and hybrid shops are unaffected.

**Mode changes.** Treat the setup as a shop setting, never a choice made independently by each device. Require owner approval, freeze new sensitive actions, release the old authority, reconcile pending changes and confirm the new assignment online before resuming. When leaving web authority, invalidate prior web permissions for these actions and reject delayed submissions. When leaving phone authority, require explicit durable phone release under AUTH-01. A disconnected or lost phone blocks the switch. Never use a change of mode to bypass recovery.

**Hybrid exceptions.** Route corrections, cancellation and holds through the same designated phone with owner authorisation. Block conflicting edits from the browser. If the phone cannot verify the relevant ticket or any known hold, suspend handover. A remote dashboard approval cannot clear an order hold.

**Checks.** Race two web tabs on a paid, ready ticket. Verify one collection. In hybrid mode disconnect the designated phone from the internet and try both actions through the web API. Reject both. Attempt a mode switch without phone release, then replay an old request after a valid switch. Neither may succeed.

## 4. Ticket and pricing rules

### IN-01 · Create a mixed ticket · P0 · Confirmed

A counter employee records a customer name, a unique ticket number, optional phone number and one promised completion date and time. The ticket contains one or more service lines. A line holds a service, quantity, unit, rate and amount. Staff can combine kilograms and individual pieces on the same ticket. Customer registration is unnecessary.

**Acceptance.** With no phone number, saving a named customer and two valid lines succeeds. Omitting the name or reference cannot produce a completed ticket. Staff can retrieve both lines by the same reference. Two customers with the same name remain distinct.

**Proposed details.** Generate a unique, readable reference even offline. Never reuse a reference after cancellation. Retrying the same save must return the same ticket. Let staff search the shop's available tickets by reference, name or supplied phone number. Keep a physical label on each bag with the shared ticket reference. The paper for the bag (NOTA-01) is that label. There is one bag per order for now.

**Confirmed on 25 December 2026.** Search covers every ticket in the shop, including collected and cancelled ones, and shows each ticket's status. `0812…`, `+62 812…` and `62-812…` count as the same phone number.

**Confirmed on 26 December 2026 by the project owner.** Counter staff don't ask a returning customer for everything again. While they type a name or number at intake, Laundy suggests customers from the shop's own earlier tickets, and choosing one fills in the form. Customers who gave no number are suggested too. There is still no customer account or separate customer record. See [spec 016](../specs/016_returning_customers.md).

### RATE-01 · Preserve the price at intake · P0 · Confirmed

The owner sets rates. Staff enter quantities. Calculate each line from its quantity and unit rate, then add the amounts. An existing ticket keeps the original rates after the owner changes the price list.

**Illustrative example only.** These Indonesian service names and amounts are examples. IDR is confirmed. The sample rates are illustrative.

| Service          | Quantity |           Rate |       Amount |
| ---------------- | -------: | -------------: | -----------: |
| Cuci Setrika     |     3 kg |     Rp7,000/kg |     Rp21,000 |
| Bed Cover        |  1 piece | Rp25,000/piece |     Rp25,000 |
| Setrika Saja     |     2 kg |     Rp4,000/kg |      Rp8,000 |
| **Ticket total** |          |                | **Rp54,000** |

**Acceptance.** If the first rate later becomes Rp8,000/kg, reopening the ticket still shows Rp54,000. A new ticket with the same quantities on a phone that received the new rate totals Rp57,000. A processing-only employee cannot change rates.

**Confirmed on 26 December 2026, under the project owner's standing agreement to recommended answers.** The owner may set prices at the shop or elsewhere, add a service, and stop offering one. A price is whole rupiah from 1 to 10,000,000. The name and unit of a service never change. To change them, the owner stops offering it and adds a new one.

**Validation.** Reject zero and negative quantities and fractional pieces. Display the rate version used when a phone is offline. Never silently reprice a saved order on reconnection.

**Confirmed pricing.** Use IDR with no minimum charge. Take the final weight at intake in steps of 0.01 kg. Require positive quantities and whole pieces. Reject excessive precision and provisional weights. Round each line once to the nearest rupiah, halves up, then sum. Example boundary check: 0.01 kg at Rp7,050/kg gives Rp70.50 before rounding and Rp71 billed.

**Offline quotes.** Show the age of the last confirmed local rate list and honour that version. Block a line with no known rate. Test two phones with different versions using the example above. Save one Rp54,000 and one Rp57,000 ticket. Both totals must survive reconciliation unchanged.

## 5. From drop-off to handover

### FLOW-01 · Track service progress · P0 · Confirmed outcome

Staff track each line independently. The whole order becomes Ready only after every line is finished. The customer collects all services together. If pickup times differ, create separate tickets at drop-off.

**Proposed normal states**

| State       | Entry condition                                         | Allowed next normal action              |
| ----------- | ------------------------------------------------------- | --------------------------------------- |
| Received    | Ticket saved, no work started                           | Start a line                            |
| In progress | Work has begun and at least one line remains unfinished | Start or finish remaining lines         |
| Ready       | All lines finished                                      | Confirm payment if needed, then collect |
| Collected   | Complete handover recorded                              | View history only                       |
| Cancelled   | Counter staff or the owner cancel under EXC-01          | View history only                       |

Each line progresses from Received to In progress to Ready. Payment is a separate property. A paid ticket may still be in progress. A ready ticket may still be unpaid. Cancellation requires separate rules.

**Confirmed on 25 December 2026.** Processing staff may reopen a finished line with a reason until the ticket is collected. The line returns to In progress and the history keeps every finish and reopening. A paid ticket may be reopened but cannot be collected until every line is finished again. The ready time is then the latest finish. A started line cannot be returned to Received.

**Acceptance.** Finish the clothes first and leave the bed cover unfinished. The ticket remains in progress and collection is unavailable. Finish the bed cover and all remaining lines. Ready appears once and the actual ready time is retained.

### LATE-01 · Distinguish lateness from waiting · P0 · Confirmed

One promised time governs the entire ticket. An unfinished active ticket is overdue only after that time passes. Count a ticket once even if several lines are late. Finished tickets awaiting collection have their own list. Payment status does not decide whether a ticket is late.

**Acceptance example.** At 14:00, a ticket due at 14:00 is not yet overdue. At 14:01 with one unfinished line it counts once. At 14:12 the final line finishes. The ticket leaves the active overdue list and appears under awaiting collection, even if unpaid. On collection it leaves that list too.

**Proposed.** Sort overdue tickets by earliest promise. Show unfinished services and the original promise. Retain actual completion for later review. Exclude cancelled and collected orders from both active lists. Use the shop's local time.

**Confirmed on 26 December 2026, under the project owner's standing agreement to recommended answers.** The owner at the shop may change a promise under EXC-01, with a reason. The history keeps the original.

### MSG-01 · Tell the customer on WhatsApp · P1 · Confirmed

A customer who agrees gets one WhatsApp message when the order is taken in, one when everything is ready, and one when they have paid. Whoever pays at drop-off gets one message for both. The messages come from the shop's own number through [GOWA](https://github.com/aldinokemal/go-whatsapp-web-multidevice), which runs on the shop's server and costs nothing. WhatsApp hasn't approved GOWA and may ban a number that uses it, so the shop uses a separate one. See [spec 017](../specs/017_whatsapp_messages.md).

**Acceptance.** Intake, progress and collection work the same while WhatsApp is down. Nobody gets a message without agreeing, or the same message twice. An order on hold, reopened, collected or cancelled is never announced as ready. When a customer couldn't be told that the order is ready, staff see that they have to call.

**Open.** How long to keep the chats that GOWA stores. It needs them to recognise a repeated message, and deletes them when the owner disconnects the number.

### NOTA-01 · Give the customer a nota · P1 · Confirmed

Every order has a nota in Indonesian to print or save as a PDF: the shop's name, address, phone number and terms, the reference, the customer's name, both times, each service with its price, the total, and whether it is paid. It fits receipt paper of 58 mm and larger, and A4. It isn't a tax invoice. An owner writes the shop's address, phone number and terms once, and may leave any of them out. See [spec 018](../specs/018_nota.md) and [spec 019](../specs/019_shop_details.md).

**Confirmed on 27 December 2026 by the project owner.** Two papers are printed when an order is taken in: the nota, which the customer keeps and brings back, and one for the bag. Both say "LUNAS" or "BELUM LUNAS". The paper for the bag also has the prices, but neither the phone number nor the terms. There is one bag per order for now. See [spec 020](../specs/020_pay_now_or_on_collection.md).

**Acceptance.** The papers say "LUNAS" only for a recorded payment. They leave out the customer's phone number and staff's notes. A cancelled order, and one that an owner still has to check after a recovery, has none. Staff can't print what may be out of date.

**Open.** What the shop's terms should say. The owner writes them, and Laundy suggests nothing, because consumer law limits what a business can exclude.

### LANG-01 · Use the app in English or Indonesian · P1 · Confirmed

Each person chooses the language of the app on the sign-in page or beside their own name, and keeps it on every computer. Until then it is the language of the browser. Customers always get Indonesian: the nota, the bag paper and the WhatsApp messages. See [spec 022](../specs/022_app_language.md).

**Acceptance.** Changing the language keeps what was typed. It never changes an amount, a time, a status or what someone may do.

### PAY-01 · Record full payment · P0 · Confirmed

Accept full payment at drop-off or collection. Authorised counter staff record Paid through the current authority (§3) after receiving payment outside Laundy. Record Paid or Unpaid. For Paid retain staff identity, device or browser session and time. No deposits, partial balances or gateway integration.

**Confirmed on 26 December 2026 by the project owner.** Staff record whether the customer paid in cash, by bank transfer or by QRIS. A transfer or QRIS payment also needs a photo of what the customer showed, or a written reason why there is none. The photo is evidence for the shop and never a confirmation by the bank. This replaces the earlier rule that no payment method or transfer reference is required. See [spec 015](../specs/015_payment_method_and_daily_summary.md).

**Confirmed on 27 December 2026 by the project owner.** At drop-off, staff ask whether the customer pays now or on collection. A new ticket can't be saved without the answer. A payment at drop-off is saved together with the ticket, or neither is. See [spec 020](../specs/020_pay_now_or_on_collection.md).

**Acceptance.** An unpaid ticket can enter processing. Paying at intake does not mark it Ready. An authorised counter employee on another phone cannot mark it Paid. Repeated confirmation produces one payment record. A customer who paid at intake is not asked to pay again.

### OUT-01 · Complete collection · P0 · Confirmed

Verify the ticket, check all lines and full payment, then confirm collection through the current authority (§3). Collection applies to every line together.

| All lines ready | Fully paid | Authorised counter employee using current authority | Result                                                       |
| --------------- | ---------- | --------------------------------------------------- | ------------------------------------------------------------ |
| No              | Either     | Yes                                                 | Show unfinished work and block collection                    |
| Yes             | No         | Yes                                                 | Require full payment                                         |
| Yes             | Yes        | No                                                  | Block and identify the permitted counter route               |
| Yes             | Yes        | Yes                                                 | Permit one confirmed handover for an active, verified ticket |

**Confirmed on 25 December 2026.** Before confirming a collection, staff compare the ticket reference with the customer's ticket and with the label on every bag.

**EXC-01 · P0 · Confirmed.** Only the owner at the shop may correct an unpaid, uncollected order. Counter staff and the owner may cancel an uncollected order at the shop. Record a reason and preserve history. Require owner review and a recorded reason for conflicts or a lost ticket. Require independent proof before lost-ticket release. A name alone is insufficient. Without proof, keep collection blocked. Review never grants payment or collection rights. Handle paid disputes manually outside Laundy and suspend handover until resolved.

**Confirmed on 27 December 2026 by the project owner.** Counter staff can cancel, because the owner isn't always at the shop. A paid order can be cancelled once all of its money went back, in cash or by transfer. Laundy records who gave it back, when, how and why, and shows that to the owner with the payments of the day. While an order is on hold, only the owner can cancel it. Giving back a part, or money for a collected order, stays outside Laundy. See [spec 020](../specs/020_pay_now_or_on_collection.md).

**Checks.** Block a paid cancellation that doesn't say how the money went back, a cancellation by counter staff during a hold, a correction by anyone but the owner, and a remote edit. Reject repeat collection after restart. Test a lost ticket without proof and a disputed paid ticket. Both remain held.

**Confirmed on 26 December 2026, under the project owner's standing agreement to recommended answers.** Check these with the shop owner before real use.

- **Corrected weight.** Apply the rate from intake and keep both totals.
- **Lost ticket.** Two kinds of proof count: a photo or copy of the ticket that shows its reference, or an answered call or message to the phone number on the ticket. An identity card shows only a name, so it doesn't count.
- **Dispute.** The owner settles it with the customer outside Laundy, then records how. Only then can the laundry be handed over.

## 6. Shared work and owner visibility

### OFF-01 · Share orders before internet returns · P0 · Confirmed

Both Android phones remain on the same shop Wi-Fi when the external internet connection fails. They must exchange new orders and progress without waiting for cloud access. No computer or permanent phone server is required by the product brief. **Confirmed target.** With both apps open, enrolled and connected to shop Wi-Fi without internet, each saved change must appear on the other phone within 5 seconds in either direction. Measure from successful local save to visible peer update on one clock. Record every delay. Exactly 5 seconds passes, anything longer fails. Locked or disconnected phones are separate recovery cases. Performance is unverified.

**Acceptance.** Disconnect the internet and disable mobile data. Phone A creates a ticket. Phone B finds it and finishes the services. A sees Ready before internet returns. An order that becomes visible only after reconnection fails this requirement.

### AND-02 · Android interruption and recovery checks · P0 · Proposed

- **Permission denied.** Where Android requests local access, deny it on one phone. Show that sharing is unavailable and keep saved changes pending. After permission is restored, verify delivery exactly once.
- **Screen locked.** Lock B, update a ticket on A, then unlock and reopen B while internet is still unavailable. Verify B receives the update without re-entry. Record separately whether the update arrived while locked or only after reopening. Continuous background operation is unverified.
- **Restart.** Save an unshared ticket, close and reopen the app, then restore the local link. Verify the same reference is delivered once and restarting does not transfer counter authority.

### OFF-02 · Distinguish disconnection from an internet outage · P0 · Proposed

| Situation                         | Staff behaviour                                                                                                          | Owner behaviour                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Web only, disconnected            | Suspend browser writes and resolve uncertain submissions under WEB-02                                                    | Show last confirmed view if available. No missing-phone warning  |
| Shop connected (mobile or hybrid) | Confirm local save, peer delivery and online receipt separately                                                          | Show the latest confirmed view                                   |
| Internet down, local link working | Continue shared work on phones only. Web writes stop. Only the designated phone records verified payments and collection | Show the last confirmed snapshot and its age                     |
| Phones cannot reach each other    | Mark new intake as local only. Hold uncertain handovers. Do not claim another phone received the order                   | Warn of incomplete coverage when detectable                      |
| Designated phone fails            | Pause payment and pickup until safe under AUTH-01                                                                        | Show uncertainty and block reassignment pending safe recovery    |
| Connection returns                | Deliver outstanding changes once, reconcile and report conflicts                                                         | Refresh confirmed records and retain warnings for remaining gaps |

A parallel paper record for observation cannot authorise payments or pickups during a phone failure.

### SYNC-01 · Handle retries and conflicts · P0 · Proposed

Store pending changes across an app restart. Repeating a change must not duplicate a ticket, payment or handover. A delayed older message cannot reopen a collected ticket. If one phone cancels a ticket while another marks it Ready, retain both events, flag the conflict and suspend release until an authorised reviewer resolves it. Do not pick a winner solely by device time.

**Acceptance.** Replay a payment twice and show one recorded payment. Deliver an older Ready update after collection and verify the order stays collected. Disconnect one phone, create contradictory changes and show the unresolved case with both histories. The owner reviews at the shop under EXC-01. Keep the hold if no approved resolution exists.

### OWNER-01 · Check the shop remotely · P0

**Confirmed.** The owner can identify overdue tickets without calling staff. Finished tickets awaiting collection remain separate.

**Confirmed owner dashboard scope.** The owner monitors orders, administers staff and prices, and approves phone transfers. Keep ticket changes at the shop. Deny dashboard edits to tickets, payments and pickup even through direct requests. Check active phones every minute during a shift. At 2 minutes without contact from any active phone warn of incomplete coverage and display the last confirmed time. Test 119 and 120 seconds since contact. A warning grants no authority.

**Web-only coverage (proposed).** With no active phones expected, do not start a phone timer. A connected owner can review server-confirmed tickets even if the counter browser disconnects. Show the last successful dashboard refresh and avoid claiming the counter is staffed. If dashboard refresh fails, mark the view stale immediately. In hybrid shops a browser refresh never resets a phone timer.

**Proposed display rules.** Show reference, promise, unfinished lines, status and last confirmed time. Keep contact details out of this view. Distinguish no overdue work, no data yet, stale data and partial coverage. Show counts as of the last reliable snapshot. If a deadline passed after that snapshot, label the ticket unverified. Do not infer that the staff missed the deadline.

**Confirmed on 26 December 2026, under the project owner's standing agreement to recommended answers.** The web-only coverage and display rules above apply. A customer's name counts as a contact detail and is left out of this view, like the phone number. A snapshot is also stale once it is 2 minutes old.

**Confirmed on 26 December 2026 by the project owner.** The owner also gets a daily summary of payments, with totals by method and by staff member, at the shop and remotely. It has no customer names or phone numbers. Photos can only be opened at the shop. It is for comparing with the cash drawer and the bank account, and isn't accounting. See [spec 015](../specs/015_payment_method_and_daily_summary.md).

**Acceptance.** At 13:50 the last snapshot contains an unfinished order due at 14:00. At 14:15 without an update, show the uncertainty. If one active phone remains online and another stops reporting, the online phone alone cannot establish that all changes arrived. Test with a separate owner phone using its own internet connection.

## 7. Information and protection

The following is a proposed minimum record of the business events. It does not prescribe a database or framework.

| Record            | Required meaning                                                                                            | Rule to preserve                                                     |
| ----------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Provider and shop | Provider identity, branch identity and local time zone                                                      | Never mix providers' tickets or prices                               |
| Staff membership  | Individual, permitted roles, active status                                                                  | Combined roles remain subject to device restrictions                 |
| Shift authority   | Shop mode, shift, server or designated phone, assignment and release history                                | At most one active authority for both actions                        |
| Rate              | Service, unit, amount, effective version                                                                    | Ticket retains the rate applied at intake                            |
| Ticket            | Reference, customer name, optional phone, promise, intake, total, payment state, ready and collection times | One promise and one complete handover                                |
| Service line      | Ticket reference, service, quantity, unit, original rate, amount, progress                                  | One unfinished line keeps the ticket out of Ready                    |
| Change history    | Unique change, actor, device or browser session, ticket, action, time, reason where relevant                | Retries preserve one effect and sensitive corrections remain visible |
| Delivery status   | Local save, peer acknowledgement, online receipt, conflict                                                  | Never present a local save as confirmed elsewhere                    |

**P0 quality safeguards · proposed unless confirmed below**

- **SEC-01.** Restrict access by provider, person and action. Protect records on shared computers and phones, during transfer and in backups. Pair authorised phones only. On shared computers clear sensitive views on sign-out. Test browser Back and session expiry. Reject direct requests with expired credentials. Require a second sign-in factor for the remote owner. Test cross-provider access with synthetic records.
  **Confirmed on 26 December 2026, under the project owner's standing agreement to recommended answers.** A session is at the shop only when its person signed in on a computer that an owner registered as a shop computer. That is the owner's recorded word, because no technique proves where a computer stands. Registering needs an owner who signed in with a second factor, a code from an authenticator app. An owner elsewhere has access only with that second factor, and may not do shop work. Nobody else has access outside the shop. A second factor can only be set up within 24 hours after choosing a password with a link, or in a session that began with one. Making someone an owner, or giving an owner a password link, takes a session that began with a second factor. A password that someone saw at the counter is therefore not enough, not even at the shop. A shop computer signs out after 30 minutes without input, and every session ends 12 hours after signing in.
- **SEC-02.** **Confirmed window.** Offline Android staff access expires 12 hours after the last successful online sign-in. At expiry require online authentication. Proposed controls: lock on reopening, preserve pending work, prevent restart or clock changes extending access, and block access if elapsed time cannot be trusted. Test at 11 h 59 min and 12 h, including a restart. A lost phone cannot receive immediate remote revocation while offline. Lock local access, revoke future online access, and verify recovery before restoring shift authority. Never promise recovery of an order stored only on a lost phone.
- **REC-01.** Back up synchronised records separately and test a restore. Proposed frequency is daily. Record any missing period explicitly. Confirm acceptable loss, recovery time, retention and deletion rules before real customer data is used. **Confirmed on 26 December 2026, under the project owner's standing agreement to recommended answers:** backups are encrypted with a public key whose private half is never on the server, leave out sessions and password links, and are only ever restored into a new database, where every table is compared. Where they are kept, for how long and by whom stays open. After a restore, no earlier password, link, session or shop computer works, ticket numbers jump ahead so that none repeats, and every order that was open in the backup is blocked until an owner at the shop has recorded what became of it.
- **USE-01.** Complete applicable journeys on each client. Verify keyboard-only browser use, visible focus and readable errors. Use readable status text alongside colour. Preserve entered data after a failed save where safe. State whether the user should retry, reconnect or contact the owner. Test large phone text settings and interrupted sessions.

## 8. Measures and release checks

The 5-second sharing limit, 12-hour access limit and 2-minute warning are confirmed requirements. Other numeric targets are proposals. No performance has been measured.

| Check                   | Proposed pass condition                                                                                                                    | Evidence                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| WEB-01, WEB-02          | Complete §2 on one computer with no phones. Recover a lost response once and block offline writes                                          | Browser and OS, account changes, server history before and after retry                   |
| MIX-01, AUTH-02         | One shared ticket after reconnect. No concurrent authority, stale release or duplicate payment                                             | Cross-client timeline, denied requests and assignment history                            |
| AND-01, AND-02          | Complete the staff journey on Android and verify recovery after denied access, screen lock and restart                                     | Phone models, Android versions, app build and observed results per case                  |
| OWNER-01, LATE-01       | Five connected checks identify all late references without calling staff, including a check with none overdue                              | Dated owner answers compared with shop records at the same time                          |
| IN-01, RATE-01          | Mixed-ticket example totals correctly before and after a rate change                                                                       | Old and new ticket breakdowns                                                            |
| FLOW-01, PAY-01, OUT-01 | Every blocked case stays blocked and the permitted case records exactly one collection                                                     | Role, client, authority, state and resulting history                                     |
| OFF-01, OFF-02          | During 30 minutes without internet, both open apps display each peer change within 5 seconds and no confirmed ticket is lost or duplicated | Observed delay, connection state, restart and reference counts                           |
| SYNC-01                 | Within two minutes of all phones reconnecting, uncontested records agree and all remaining conflicts are identified                        | Side-by-side history and outstanding changes                                             |
| OWNER-01                | With one-minute check-ins, two missed intervals flag incomplete coverage for an active phone                                               | Disconnect one phone and then the whole shop. Verify zero expected phones cause no alert |
| AUTH-01, EXC-01         | Transfer requires both conditions. Phone loss pauses payment and pickup. Disputed or unverified release stays blocked                      | Transfer, restart, offline loss, paid correction and lost-ticket records                 |
| SEC-01, SEC-02, REC-01  | Wrong roles and other providers cannot access protected work. A replacement restores confirmed records                                     | Access results and documented missing data                                               |
| USE-01                  | Staff can tell whether a change is local, shared or online without relying on colour                                                       | Observed counter walkthrough                                                             |

Measure typical daily volume, peak simultaneous use and current owner calls before the pilot. Measure local delays separately from online recovery.

## 9. Dependencies, risks and release order

**Proposed sequencing.** Validate the web journey early because it delivers a complete single-counter workflow without device pairing. Run the Android trial independently. Hybrid operation adds the greatest coordination risk. Require evidence from both paths before testing it. A web pass cannot satisfy the mobile or hybrid checks.

| Stage                  | Scope and dependency                                                                               | Exit evidence                                                                                             |
| ---------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 0 · Independent trials | One browser with synthetic records for WEB-01 and WEB-02. Separately run OFF-01 on personal phones | §10 evidence for each available setup and outstanding compatibility gaps                                  |
| 1 · Online shop        | Staff sign-in, rates, tickets, progress, counter permissions and owner dashboard                   | WEB-01, WEB-02, IN-01, RATE-01, FLOW-01, LATE-01, PAY-01, OUT-01, EXC-01, OWNER-01 and web AUTH-02 checks |
| 2 · Android shop       | Mobile journey, enrolled devices, offline sharing, authority transfer and recovery                 | AND-01, AND-02, OFF-01, OFF-02, AUTH-01, SEC-02 and SYNC-01 plus stage 1 business checks on phones        |
| 3 · Hybrid shop        | Shared records, controlled transitions and incomplete coverage                                     | MIX-01, AUTH-02, SYNC-01 and OWNER-01 pass under network interruption and competing requests              |
| 4 · Second provider    | Separate data, repeatable setup, support and upgrade process                                       | Verify provider isolation, recovery and actual running costs                                              |

**Before any live use**, pass SEC-01, REC-01 and USE-01 plus all §8 checks applicable to that setup. Resolve its §11 blockers. Test cross-provider isolation even for the first provider. Web-only trials require no Android inventory.

Run the first shop alongside paper until differences are reconciled. Preserve physical bag references. A router may prevent phones from communicating despite shared Wi-Fi. Phone power settings may delay delivery. A staff member leaving with the designated phone may interrupt collection. These are trial risks, not observed failures.

**Commercial proposal.** Offer one common product configured separately per provider. Evaluate a one-time licence and setup fee with separately funded hosting and support. Confirm who operates the service, pays for it, updates it and restores backups. No sale price, subscription, hosting provider or second edition has been approved.

## 10. Independent trials and evidence

**WEB-01 / WEB-02 · Single-computer trial.** Use a synthetic shop with zero phones and an isolated test service. Run the §2 walkthrough with the Rp54,000 ticket. Verify the owner dashboard shows no missing-phone warning. Try a forbidden dashboard edit and test sign-out on the shared computer. Interrupt one submission before delivery and another after the server commits it. Compare the ticket and action history after reload. Stop on leaked data, duplicate records or an unauthorised action. Report browser, operating system, role, steps, expected and observed results, evidence and unresolved issues. Mark missing capabilities unverified. No live payments, deployment or customer records.

> **OFF-01 · Verify the Android connection first.** Record both phone models, Android versions, app build, permissions and Wi-Fi setup. With the internet disabled, send a fresh test reference from A to B and return a changed status to A. Repeat in reverse. Record the connection and compare each visible update against 5 seconds. This supersedes the pending delay in the earlier Flutter trial brief. Bluetooth alone cannot prove the shop Wi-Fi path. If the test cannot run, state what is missing. A successful exchange alone does not verify the order workflow. Use only synthetic records. Keep the trial independent of production hosting and payment providers. Do not relax the offline requirement to delayed online delivery.

**Test script for subsequent execution.** For local feasibility omit the online snapshot, payment, collection and dashboard steps. Run the full script when those capabilities are available.

1. Enrol two authorised personal Android test phones and establish which one is the designated counter phone. Use a combined-role test account where needed to repeat the test in reverse. Keep the remote owner on a separate connection.
2. Confirm a baseline online snapshot. Use an isolated test router or an authorised maintenance window. Disconnect its internet uplink while preserving local Wi-Fi. Disable mobile data on both phones. Verify a previously reachable external endpoint fails on both before and after the offline exchange.
3. Create a mixed order on A. Have B retrieve it by reference. Finish one line and verify A still shows unfinished work. Finish the remaining lines and verify A sees Ready before reconnection.
4. Confirm B cannot record payment or collection if A is designated. On A, verify the unpaid block, record full payment, collect once and reject repeat collection.
5. Repeat intake and progress in reverse using a fresh reference. Break the local link separately. Verify a local save is marked as unshared. Run the interruption checks in AND-02 separately and record each outcome.
6. Restore connections. Compare references, line states, totals, payment history and owner visibility. Record missing or duplicate changes.

**Return evidence.** For each requirement report the device pair, observed connection, expected and observed result, timestamps, delay, evidence location, unresolved decisions and next check. Mark results Passed, Failed or Unverified. Missing physical phones mean device compatibility is unverified. A simulation may support logic tests only.

**Automated checks requested.** Include tests for price retention, totals, time boundaries, incomplete lines, role and designated-phone restrictions, repeated events and out-of-order updates. Keep physical network results separate. Do not claim production readiness from the trial.

### Selected technical baseline · confirmed for planning

| Area                 | Choice                                                                                     | What remains to prove                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Android              | Flutter, Dart, Riverpod for app state, Drift over SQLite for local records                 | Protect local records on personal devices. Save each change and pending delivery together. Verify restart and expiry.     |
| Shop Wi-Fi           | Bonsoir for discovery and Dart SecureSocket / SecureServerSocket for encrypted connections | Authenticate both enrolled peers, reject unknown phones, test the 5-second target. Discovery alone grants no trust.       |
| Shared web app       | TanStack Start using the selected monorepo for staff and owner access                      | Test shop permissions, browser retries, dashboard restrictions, stale snapshots and phone transfer approval separately.   |
| Connected service    | NestJS and PostgreSQL without Supabase                                                     | Test shop isolation, retry handling, and recovery. Hosting and costs remain open.                                         |
| Android distribution | Private Google Play testing after device inventory                                         | Confirm Android minimum, account prerequisites, installation and upgrade with pending changes. No publication authorised. |

**Evidence and design recommendation.** The [selected template](https://github.com/MuslimMujahid/tanstack-start-nestjs-monorepo-boilerplate/tree/a1f121d490c5f1a75834d47c395651f5b2346ef8) contains a [PostgreSQL schema using Prisma](https://github.com/MuslimMujahid/tanstack-start-nestjs-monorepo-boilerplate/blob/a1f121d490c5f1a75834d47c395651f5b2346ef8/apps/backend/prisma/schema.prisma) and [Better Auth setup](https://github.com/MuslimMujahid/tanstack-start-nestjs-monorepo-boilerplate/blob/a1f121d490c5f1a75834d47c395651f5b2346ef8/apps/backend/src/infra/auth/auth.ts). Reuse these where suitable. Verify mobile sign-in, offline expiry and owner security independently. Source inspection only.

**Proposed data path.** Both clients use NestJS for online requests. Keep database credentials on the server. PostgreSQL holds the reconciled online view. Each phone keeps its own durable local history and exchanges changes directly during outages. Deduplicate the same change arriving through both phones. Keep offline decisions subject to AUTH-01 and SEC-02. Stop the synthetic trial on unauthorised access, loss, duplication or interference with shop operations.

## 11. Open decisions and agent boundaries

| Needed before          | Decision                                                                                                                        | Why it matters                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Web pilot              | Supported browsers and computer inventory. Settled in SEC-01: shared-session timeout and how to verify at-shop access           | A role or a dashboard link alone cannot establish physical presence |
| Transaction rollout    | Approve AUTH-02, including server authority for web-only shops, designated phone for hybrid shops and mode transitions          | Avoid competing counter actions during an outage                    |
| Physical Android trial | Personal phone models and Android versions, build availability, network restrictions and expected peak load                     | Defines compatibility and what the timing evidence covers           |
| Shop use               | Physical bag identifiers. Confirm with the shop owner the corrected weight and lost-ticket proof in EXC-01                      | Keeps quotes and physical items traceable                           |
| Live handover          | Initial assignment, exceptional recovery without release, and conflict resolution options                                       | Avoids simultaneous authority and duplicate handovers               |
| Android release        | Minimum version after inventory and private test account readiness                                                              | Defines install and update eligibility                              |
| Owner reporting        | Active shift membership and shop time zone                                                                                      | Prevents misleading overdue counts                                  |
| Real customer data     | Personal device safeguards, retention of tickets, photos and WhatsApp chats, backup operator, acceptable loss and recovery time | Prevents unsupported security and recovery claims                   |
| Commercial rollout     | Setup budget, monthly cost ceiling, daily volume, pilot date and maintenance owner                                              | Establishes whether individual deployments are sustainable          |

Record decisions in this PRD before relying on them. Agents may propose technical options and estimate effort. They may not choose a paid provider, publish customer data, widen permissions, remove offline sharing, permit unpaid or partial handover, or substitute assumptions for missing evidence.

## 12. Discovery references

The OFF-01 feasibility investigation found that local exchange is possible in principle. [Android network service discovery](https://developer.android.com/develop/connectivity/wifi/use-nsd) and [Android local network protections](https://developer.android.com/privacy-and-security/local-network-permission) inform the trial. The selected Flutter networking tools in §10 remain unverified on physical devices.

The project owner's interview answers govern product behaviour. Two public ticket templates informed the mixed-service example. They are illustrative and do not establish shop policy.

- [Asih C Laundry ticket](https://www.scribd.com/document/434343150/Nota-Laundry) combines kilograms and pieces in one table.
- [Kiloan and satuan ticket](https://www.scribd.com/document/1034726533/Nota-Laundry) groups weight and piece services separately.

The independent acceptance checks and handoff structure draw on the [GitHub Spec Kit feature template](https://github.com/github/spec-kit/blob/main/templates/spec-template.md) and [OpenAI guidance on verifiable goals](https://github.com/openai/openai-cookbook/blob/main/examples/codex/using_goals_in_codex.md).
