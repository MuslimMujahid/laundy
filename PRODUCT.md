# Laundy

**Product brief · v0.1 · 25 December 2026 · Pilot planning**

Laundy helps a laundry shop track each order from drop-off to pickup and lets the owner see which promises are at risk.

## Register

product

## Users

- **Counter staff** quote mixed orders, label bags, record full payment and check that the right customer receives the entire order once.
- **Processing staff** need to know which services still need work. One employee may cover both roles.
- **Owners** set rates, manage staff and check overdue orders remotely. They need to know when the shop’s information may be incomplete.
- **Customers** receive one reference, one total and one promised finish time. They need no account.

## Problem

With a paper ticket or logbook at the shop, an owner elsewhere depends on staff for updates. A single “done” mark can be misleading when clothes are ready but a bed cover is still being cleaned. Internet outages can leave colleagues looking at different versions of the same order.

## Product Purpose

Give the team a shared answer to three questions. What remains unfinished? Has the shop missed its promise? Can the customer safely collect the order?

Judge success by comparing the owner’s overdue list with actual shop records, checking whether staff can finish a mixed order without duplicate payment or pickup, and measuring how quickly phones share changes during an outage. Baseline call frequency and field results are still unknown.

## Operating Context

A single-branch provider can work from one internet-connected computer, personal Android phones, or both. The web app combines shop operations and owner monitoring under separate permissions. Enrolled phones can share work over local Wi-Fi during an internet outage within the authorised offline window. The browser needs a connection to save changes.

## Design Principles

1. **Follow the bag.** Keep one reference across all services. A finished line leaves the rest of the order visible.
2. **Keep three questions separate.** Ready, paid and collected each mean something different. A ready order waiting for pickup is no longer overdue.
3. **Protect the quote.** Preserve the rates agreed at intake when the price list changes.
4. **Make uncertainty visible.** Tell staff whether a change is saved on this phone, shared with another phone or confirmed online. Show the owner when the last reliable update arrived.
5. **Pause uncertain handovers.** If a payment or pickup cannot be verified, explain what to check before trying again.

## Tone

Proposed wording is brief, calm and specific. For example, “Saved on this phone. Keep both phones on shop Wi-Fi to share the order.” Avoid promising that another person has seen an update.

## Accessibility & Inclusion

Proposed minimums include text labels alongside status colours, keyboard access and visible focus on the web, and readable mobile layouts with enlarged text.

## Boundaries

The pilot covers whole-ticket pickup and records payments received outside Laundy. It excludes payment processing, accounting, partial pickup, multi-branch transfers and offline browser work. Owner reports, promos, and home pickup and home delivery that each shop can turn on or off were added on 27 December 2026. They work in web-only shops. The Android app gets them when it is built. Laundy records that all of the money went back when a paid order is cancelled before collection. Other refunds and iOS are deferred. Commercial pricing is undecided.

## Evidence on Hand

The product direction comes from discovery. Two-phone sharing and live shop outcomes remain unverified. Web-only and hybrid payment authority and lost-device recovery still need decisions.

## Stack

See [PRD v0.6](docs/PRD.md) for requirements and acceptance criteria, [Architecture](ARCHITECTURE.md) for system decisions and [Data model](docs/DATA_MODEL.md) for record definitions.
