# NoCoMTG

**Find open, conflict-free venues for Magic: The Gathering & Commander nights in Fort Collins and Northern Colorado.**

Pick a date and desired play window (e.g., *Thursday 6:00–10:00 PM*) and immediately see local breweries, game stores, and late-night cafes/bars grouped into:

- **Clear to Play** — Open for your full window with no conflicting events (with live-calendar verification where public feeds exist).
- **Check Calendar** — Open (or closes within an hour of your end time) with no known recurring conflict, plus a 1-click link to check their live calendar.
- **Conflict or Closed** — Closed during your window, closes too early, or has an overlapping conflict (trivia, bingo, live music, competing tournament).

---

## How It Works

- **Curated Venue Data (`data/venues/<city>/*.yaml`):** One human-readable YAML file per venue, validated against a strict Zod schema (`src/lib/schema.ts`).
- **Nightly Calendar Sync (`scripts/sync-events.ts`):** Runs nightly via GitHub Actions (`.github/workflows/deploy.yml`) to fetch public venue event feeds (iCal `.ics`, WordPress Tribe Events JSON, Squarespace JSON) into static JSON under `public/data/`, normalized to Mountain Time (`America/Denver`).
- **Static React + TypeScript SPA (`src/`):** Built with Vite + Tailwind CSS v4 and hosted free on GitHub Pages. Shareable URL query parameters (`?date=...&start=...&end=...`) make dropping tonight's options into a playgroup chat effortless.

---

## Local Development

```bash
npm install
npm run sync      # Validate all venue YAML files & fetch live public calendars
npm run dev       # Start local dev server
```

### Scripts

- `npm run validate` — Validate all venue YAML schemas without making network calls
- `npm run sync` — Validate YAML files and sync upcoming events (next 60 days) to `public/data/`
- `npm test` — Run Vitest unit & component test suite
- `npm run typecheck` — Run TypeScript type check
- `npm run build` — Type-check and build production bundle to `dist/`

---

## Adding a Venue or City

**Curation standard:** NoCoMTG is intentionally curated for comfortable 4–5 player Commander/Magic sessions rather than listing every bar in town. Venues should have readable lighting, clean tables that fit 4–5 playmats, reasonable conversation noise (no dim/loud college dive bars), and a welcoming stance toward multi-hour tabletop play.

1. Copy an existing file from `data/venues/fort-collins/` into `data/venues/<city-slug>/<venue-id>.yaml` (e.g. `data/venues/loveland/my-brewery.yaml`).
2. Fill in hours (`HH:MM`, supporting `"24:00"` for midnight and `"01:00"`/`"02:00"` for past-midnight closes), Commander table notes, known recurring events, and an optional public `eventFeed` (`ics`, `tribe_events`, `squarespace`).
3. Run `npm run sync && npm test` to validate the schema and test any configured feed.
4. Or simply open a **[Suggest a Venue](https://github.com/Geo-Bit/nocomtg/issues/new?template=suggest-venue.yml)** issue!

---

## Custom Domain (`nocomtg.com` via Cloudflare)

The site is configured for `https://nocomtg.com` via `public/CNAME` and GitHub Pages.

Required Cloudflare DNS records (set **Proxy status: DNS only / grey cloud** while GitHub issues the TLS certificate):
- `A` `@` → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
- `CNAME` `www` → `geo-bit.github.io`

---

*Unofficial community project — not affiliated with Wizards of the Coast.*
