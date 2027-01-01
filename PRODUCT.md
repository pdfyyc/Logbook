# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

First users are students and flight instructors at Canadian flight schools that use WingRoster. They log flights and simulator sessions, check whether they are current, track progress toward a licence or rating, and print a logbook they can sign.

They use the app on a phone and on a computer equally, so logging and reviewing must work well on both.

## Product Purpose

A Canadian pilot logbook that replaces re-typing and hand-adding a paper book. It keeps flight records, totals hours, shows currency with the regulation behind it, and prints pages laid out like a real Canadian logbook. Success means a pilot can rely on it as their logbook.

## Positioning

Built for Canadian rules and the classic Canadian two-page logbook columns. It is the pilot's own app, so they keep it after leaving a school. It is planned to fill itself in from WingRoster; that connection does not exist yet.

## Operating Context

- Used alongside the paper logbook, the school's training records and Transport Canada licence applications.
- Printed flight pages carry a pilot signature line for each two-page spread, like the paper book.
- Runs in the browser with data stored locally, plus JSON backup and CSV export. Weather and airport panels use the network.

## Capabilities and Constraints

- Existing: flight log, aircraft, currency and recency, licence progress, qualifications, reports, import and export.
- Planned: the printable Canadian logbook pages and the WingRoster connection.
- Only flights and simulator sessions are logged, never ground lessons or preparatory ground instruction (PGI).
- Simulator time goes under instrument sim only and never counts toward total time.
- Instrument approaches must be loggable, with an optional type such as ILS, LPV or LNAV.
- Take-offs and landings, VFR/IFR and the hood/actual instrument split are optional entries.
- PSTAR and flight review certificate pages are optional in the printed book.
- Pilots can name blank columns for their own hours.
- Aeroplanes only.
- Regulatory figures must come from a verified source; see AGENTS.md.
- Undecided: what the second instructor logs when two fly together.

## Brand Commitments

- Name: Philip calls it "Wingroster's logbook". The print design spells it "WingRoster Logbook"; the final spelling is not confirmed. The app still shows "Logbook".
- It should look professional and modern, not like a spreadsheet.

## Evidence on Hand

No testimonials, customer counts or pricing exist for this product. Do not invent them.

## Product Principles

1. When in doubt, understate currency and progress rather than overstate them.
2. Show the rule and the flights behind every status.
3. Keep the familiar Canadian logbook structure on paper.
4. The record belongs to the pilot, not the school.
5. Phone and computer are equal.
