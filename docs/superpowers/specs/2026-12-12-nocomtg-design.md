# NoCoMTG — Design Specification

**Date:** 2026-12-12
**Status:** Approved for implementation
**Repository:** `Geo-Bit/nocomtg` (public, GitHub Pages)
**Local Workspace:** `/Users/geo/Documents/dev/NoCoMTG`

---

## 1. Purpose & Scope

**NoCoMTG** is a public, zero-backend GitHub Pages web application that helps Magic: The Gathering players — especially 4–5 player Commander pods — find open, welcoming venues in **Fort Collins, Colorado** (architected to expand across Northern Colorado: Loveland, Timnath, Windsor, Greeley).

### Problem Solved
Coordinating an evening Magic session outside someone's house is surprisingly hard: many taprooms close at 9 PM, breweries host recurring trivia/bingo/live music nights, and game stores host competing tournaments. Players need a fast, mobile-first way to pick a date and play window (e.g., *Thursday 6:00–10:00 PM*) and immediately see which local venues are open late enough and free of conflicting events.

### Non-Goals
- No playgroup RSVP/scheduling, user accounts, authentication, or private data collection.
- No brittle scraping of login-walled platforms (Instagram/Facebook).
- No map view in v1 (ranked venue cards + 1-click Google Maps links keep mobile UX fast and focused).

---

## 2. Architecture

Static **Vite + React + TypeScript + Tailwind CSS** SPA deployed to **GitHub Pages**, paired with a **nightly GitHub Action** that validates venue YAML files and syncs public venue event feeds into static JSON artifacts.

```text
data/venues/<city>/*.yaml       (human-curated source of truth, validated by Zod)
          │
          ▼
scripts/sync-events.ts          (runs nightly in GitHub Actions + locally via `npm run sync`)
  ├── Validates all venue YAML files against VenueSchema
  ├── Politely fetches configured public feeds (ICS, Tribe Events JSON, Squarespace JSON, RSS)
  ├── Classifies events into: conflict | busy | mtg_event
  └── Emits static JSON:
        public/data/venues.json
        public/data/events.json
        public/data/meta.json   (syncedAt + per-venue feed status)
          │
          ▼
src/ (React + TypeScript SPA)
  ├── Loads static JSON on startup
  ├── Pure availability engine evaluates (venue, events, date, start, end)
  ├── Groups into: Clear to Play | Check Calendar | Conflict or Closed
  ├── Syncs filter state with URL query parameters for easy playgroup sharing
  └── Links to pre-filled GitHub Issue forms for community suggestions & updates
```

---

## 3. Data Model (`src/lib/schema.ts`)

### Venue YAML (`data/venues/<city>/<id>.yaml`)
- `id`: kebab-case unique slug (e.g., `haunted-game-cafe`)
- `name`: display name
- `city`: city name (e.g., `Fort Collins`) — supports multi-city Northern Colorado expansion
- `neighborhood`: local area (e.g., `Midtown`, `Old Town`, `West FoCo`, `Campus West`, `South FoCo`, `North FoCo`)
- `category`: `'lgs' | 'brewery' | 'cafe_bar'`
- `address`, `mapsUrl`, `website`, `calendarUrl` (optional)
- `hours`: map of `mon`..`sun` → `{ open: "HH:MM", close: "HH:MM" } | null`
  - Supports past-midnight closing times (`"24:00"` for midnight, or `"01:00"`/`"02:00"` when `close < open`, interpreted as next morning).
- `mtgProfile`:
  - `tableSize`: `'spacious' | 'medium' | 'tight'` (benchmarked for 4–5 Commander playmats)
  - `lighting`: `'bright' | 'moderate' | 'dim'`
  - `noise`: `'quiet' | 'moderate' | 'lively'`
  - `allAges`: `boolean` (`false` = 21+ or 21+ evenings)
  - `food`: `'full_kitchen' | 'food_trucks' | 'snacks' | 'byo_food' | 'none'`
  - `drinks`: `'beer_craft' | 'full_bar' | 'coffee_tea' | 'non_alcoholic_only'`
  - `cost`: `'free' | 'purchase_expected' | 'table_fee'`
  - `costNote`: optional string
  - `commanderNotes`: practical local guidance (table layout, mezzanine/patio tips, reservations, parking)
- `recurringEvents`: array of recurring schedule items:
  - `title`, `day` (`mon`..`sun`), optional `weeksOfMonth` (`number[]`, e.g., `[1, 3, 5]` for 1st/3rd/5th Tuesday), `start` (`HH:MM`), `end` (`HH:MM`), `impact` (`'conflict' | 'busy' | 'mtg_event'`), optional `notes`
- `eventFeed` (optional): `{ type: 'ics' | 'tribe_events' | 'squarespace' | 'rss' | 'none', url?: string }`
- `lastVerified`: `YYYY-MM-DD`

### Synced Event (`public/data/events.json`)
- `venueId`, `title`, `date` (`YYYY-MM-DD` in `America/Denver`), `start` (`HH:MM`), `end` (`HH:MM`), `allDay` (`boolean`), `impact` (`'conflict' | 'busy' | 'mtg_event'`), `source` (`'feed'`), optional `url`, optional `description`

---

## 4. Availability & Conflict Engine (`src/lib/availability.ts`)

Given a venue, its synced events, feed sync status, target `date` (`YYYY-MM-DD`), and desired play window `[start, end]` (in `HH:MM`, supporting past-midnight end times):

1. **Hours check:**
   - If closed that day, or venue opens at/after requested end, or venue closes at/before requested start → **`conflict`** (`hoursStatus: 'closed'`).
   - Compute overlap minutes between venue hours and requested window, plus `earlyCloseMinutes` (how many minutes before requested `end` the venue closes) and `lateOpenMinutes`.
   - If `earlyCloseMinutes > 60` or playable overlap < 90 minutes → **`conflict`** (`hoursStatus: 'closes_too_early'`).
   - If `0 < earlyCloseMinutes <= 60` or `lateOpenMinutes > 0` → at best **`check`** (`hoursStatus: 'partial'`), showing exact closing time and shortfall.
   - Otherwise → `hoursStatus: 'open_full'`.
2. **Event overlap & deduplication:**
   - Expand `recurringEvents` matching that date's day-of-week and optional `weeksOfMonth` (`Math.ceil(dayOfMonth / 7)`).
   - Merge with date-specific synced feed events for that `venueId` and `date`.
   - Deduplicate when a synced event overlaps a recurring event with a similar normalized title (preferring the live feed event).
   - Filter to events whose `[start, end]` overlaps the requested play window (or `allDay: true`).
3. **Bucket assignment:**
   - **`conflict` ("Conflict or Closed")**: `hoursStatus` is `'closed'` or `'closes_too_early'`, OR any overlapping event has `impact === 'conflict'`.
   - **`check` ("Check Calendar")**: Not in `conflict`, AND any of:
     - `hoursStatus === 'partial'` (closes up to 60 min early or opens slightly after start), OR
     - overlapping `impact === 'busy'` event, OR
     - venue has no live synced feed (or last feed sync failed) — reminding the user to glance at the venue's live calendar before heading out.
   - **`clear` ("Clear to Play")**: `hoursStatus === 'open_full'`, live feed synced cleanly with zero overlapping `conflict`/`busy` events (note: `mtg_event` like Casual Commander or FNM is surfaced as a positive highlight badge rather than a blocker!).
   - *Design refinement:* What about venues with reliable low-event schedules (e.g., Alleycat Coffee House)? Setting `eventFeed: { type: 'none' }` places them in **Check Calendar** unless explicitly marked `lowEventRisk: true`? Better: keep the rule honest and predictable — **Clear to Play** means *"Open full window, no known conflicts (live calendar verified OR low-event-risk venue with no recurring conflicts)"*, and display a transparent badge (`Live calendar verified` vs. `Recurring schedule only — verify live calendar`) so players always know the exact confidence level! Specifically:
     - `clear`: Full hours open, zero overlapping `conflict` or `busy` events, AND (`feedStatus === 'ok'` OR `venue.eventConfidence === 'low_event_venue'`).
     - `check`: Full hours with unverified/no-feed venue that regularly hosts one-off events (`eventConfidence: 'check_calendar'`), OR feed errored, OR `hoursStatus === 'partial'`, OR overlapping `busy` event.
     - `conflict`: Closed, closes >60 min early / <90 min playable, or overlapping `conflict` event.
4. **Ranking within each bucket:**
   - Higher playable coverage → live calendar verified → spacious tables → later closing time → alphabetical.

---

## 5. Event Feed Sync Pipeline (`scripts/sync-events.ts`)

- Runs locally (`npm run sync`) and nightly in GitHub Actions (`0 11 * * *` UTC).
- Adapters:
  - **`ics`**: Parses standard iCalendar `.ics` feeds (including recurring `RRULE` expansion over `[today - 1d, today + 60d]` in `America/Denver`) using `node-ical`.
  - **`tribe_events`**: Parses WordPress The Events Calendar REST API (`/wp-json/tribe/events/v1/events`).
  - **`squarespace`**: Parses Squarespace event collection JSON (`?format=json`).
  - **`rss`**: Parses simple RSS/Atom XML feeds for date-bearing items.
- **Event Impact Classifier (`src/lib/classifier.ts`):**
  - `mtg_event`: matches Commander, EDH, Magic: The Gathering, MTG, FNM, Friday Night Magic, Draft, Standard, Modern, Pioneer, Pauper, Cube, Two-Headed Giant. (Note: Prerelease / RCQ / Store Championship / Sealed Tournament → classified as `conflict` if it fills tables, or `mtg_event` with note — specifically we classify open casual Magic/Commander/FNM as `mtg_event` and large tournaments/prereleases as `busy` so pods know tables may be tight!)
  - `conflict`: matches trivia, bingo, live music, band, jam, karaoke, comedy, open mic, private event/party/rental, closed, paint/painting, euchre, tournament, warhammer, yu-gi-oh, pokemon, lorcana, run club, yoga.
  - `busy`: food truck, tap release, market, pop-up, happy hour, tour, mahjong, craft, or other general events.
- **Resilience:** Each feed fetch uses a 15-second timeout and polite `User-Agent: NoCoMTG-EventSync/1.0 (+https://github.com/Geo-Bit/nocomtg)`. A single venue fetch failure logs a warning in `public/data/meta.json` (`status: 'error'`) without failing the build. Schema validation errors in `data/venues/**/*.yaml` DO fail CI immediately.

---

## 6. UI & Community Contribution

- **Mobile-first dark tavern slate/emerald-amber theme** built with Tailwind CSS v4.
- **Sticky Pick-a-Night controls:** Date picker + quick day chips (`Tonight`, `Tomorrow`, `Thu`, `Fri`, `Sat`, `Sun`), Start/End time window selectors + quick presets (`6–10 PM`, `7–11 PM`, `1–5 PM`), City filter, and **Share Night** button copying the exact query-param URL.
- **Category & Commander Tag Filters:** Category pills (`All`, `Breweries`, `Game Stores`, `Cafes & Bars`), Commander filter chips (`Spacious Tables`, `Food`, `Beer / Bar`, `All Ages`, `Quiet / Bright`, `Free to Play`), and text search.
- **Venue Cards:** At-a-glance status, closing time, neighborhood, table-size & vibe badges, overlapping events list, expandable Commander play notes + weekly hours + upcoming events, **Directions**, **Check Calendar**, and **Report Update** (pre-filled GitHub Issue URL).
- **Community Workflows:**
  - `.github/ISSUE_TEMPLATE/suggest-venue.yml` — structured form to suggest a new Fort Collins / NoCo venue.
  - `.github/ISSUE_TEMPLATE/report-update.yml` — structured form to report changed hours, closed venue, or new recurring event.

---

## 7. Testing & Verification

- **Unit tests (Vitest):**
  - Schema validation (valid venues, invalid hours, missing fields).
  - Availability engine: full open, closed day, early closing (<=60m partial vs >60m conflict), past-midnight hours (`24:00`, `02:00`), overnight play windows, weekly & nth-weekday-of-month recurrence, live feed overlap, recurring+feed deduplication, `mtg_event` vs `busy` vs `conflict` bucketing, ranking order.
  - Event classifier & ICS/JSON parser helpers.
  - URL query-state serialization/deserialization.
- **Component tests (Vitest + Testing Library):** Rendering grouped sections, switching dates/times, toggling tag filters, empty states.
- **End-to-end build & live sync verification:** `npm run sync` against real Fort Collins ICS feeds, `npm test`, `npm run typecheck`, `npm run build`, and live GitHub Pages deployment verification.
