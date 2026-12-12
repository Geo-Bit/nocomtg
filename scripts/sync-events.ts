import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import {
  SyncMetaSchema,
  VenueSchema,
  type FeedSyncEntry,
  type SyncedEvent,
  type Venue,
} from '../src/lib/schema';
import {
  parseIcsEvents,
  parseSquarespaceJson,
  parseTribeEventsJson,
  toDenverParts,
} from './feed-parsers';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const VENUES_DIR = path.join(ROOT_DIR, 'data', 'venues');
const OUT_DIR = path.join(ROOT_DIR, 'public', 'data');

const USER_AGENT = 'NoCoMTG-EventSync/1.0 (+https://github.com/Geo-Bit/nocomtg)';
const FETCH_TIMEOUT_MS = 15_000;
const SYNC_DAYS_AHEAD = 60;

async function findYamlFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await findYamlFiles(full)));
    } else if (entry.isFile() && /\.(ya?ml)$/i.test(entry.name)) {
      files.push(full);
    }
  }
  return files.sort();
}

export async function loadAndValidateVenues(venuesDir = VENUES_DIR): Promise<Venue[]> {
  const files = await findYamlFiles(venuesDir);
  if (files.length === 0) {
    throw new Error(`No venue YAML files found in ${venuesDir}`);
  }

  const venues: Venue[] = [];
  const seenIds = new Set<string>();

  for (const file of files) {
    const raw = await readFile(file, 'utf8');
    const parsed = YAML.parse(raw);
    const result = VenueSchema.safeParse(parsed);
    if (!result.success) {
      const issues = result.error.issues
        .map((i) => `  - ${i.path.join('.') || '<root>'}: ${i.message}`)
        .join('\n');
      throw new Error(`Schema validation failed for ${path.relative(ROOT_DIR, file)}:\n${issues}`);
    }
    if (seenIds.has(result.data.id)) {
      throw new Error(`Duplicate venue id "${result.data.id}" in ${file}`);
    }
    seenIds.add(result.data.id);
    venues.push(result.data);
  }

  return venues.sort((a, b) => a.name.localeCompare(b.name));
}

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/calendar, application/json, application/xml, text/plain, */*',
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function syncVenueFeed(
  venue: Venue,
  windowStart: Date,
  windowEnd: Date,
  windowStartISO: string,
  windowEndISO: string
): Promise<{ events: SyncedEvent[]; status: FeedSyncEntry }> {
  if (venue.eventFeed.type === 'none' || !venue.eventFeed.url) {
    return { events: [], status: { status: 'none', eventCount: 0 } };
  }

  try {
    const res = await fetchWithTimeout(venue.eventFeed.url);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }

    let events: SyncedEvent[] = [];
    if (venue.eventFeed.type === 'ics') {
      const text = await res.text();
      events = parseIcsEvents(text, venue.id, windowStart, windowEnd);
    } else if (venue.eventFeed.type === 'tribe_events') {
      const json = await res.json();
      events = parseTribeEventsJson(json, venue.id, windowStartISO, windowEndISO);
    } else if (venue.eventFeed.type === 'squarespace') {
      const json = await res.json();
      events = parseSquarespaceJson(json, venue.id, venue.website, windowStartISO, windowEndISO);
    } else if (venue.eventFeed.type === 'rss') {
      // Basic fallback for future RSS feeds
      const text = await res.text();
      if (!text.includes('<rss') && !text.includes('<feed')) {
        throw new Error('Response is not a valid RSS/Atom feed');
      }
      events = [];
    }

    return {
      events,
      status: { status: 'ok', eventCount: events.length },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`[warn] Feed sync failed for ${venue.id}: ${message}`);
    return {
      events: [],
      status: { status: 'error', eventCount: 0, error: message },
    };
  }
}

async function main() {
  const validateOnly = process.argv.includes('--validate-only');
  const venues = await loadAndValidateVenues();
  console.log(`Validated ${venues.length} venue YAML file(s).`);

  if (validateOnly) {
    return;
  }

  const now = new Date();
  const windowStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const windowEnd = new Date(now.getTime() + SYNC_DAYS_AHEAD * 24 * 60 * 60 * 1000);
  const windowStartISO = toDenverParts(windowStart).date;
  const windowEndISO = toDenverParts(windowEnd).date;

  const allEvents: SyncedEvent[] = [];
  const feeds: Record<string, FeedSyncEntry> = {};

  for (const venue of venues) {
    const { events, status } = await syncVenueFeed(
      venue,
      windowStart,
      windowEnd,
      windowStartISO,
      windowEndISO
    );
    feeds[venue.id] = status;
    allEvents.push(...events);
    if (status.status === 'ok') {
      console.log(`  ✓ ${venue.name}: synced ${status.eventCount} upcoming event(s)`);
    }
  }

  const meta = SyncMetaSchema.parse({
    syncedAt: now.toISOString(),
    windowStart: windowStartISO,
    windowEnd: windowEndISO,
    feeds,
  });

  await mkdir(OUT_DIR, { recursive: true });
  await Promise.all([
    writeFile(path.join(OUT_DIR, 'venues.json'), `${JSON.stringify(venues, null, 2)}\n`),
    writeFile(path.join(OUT_DIR, 'events.json'), `${JSON.stringify(allEvents, null, 2)}\n`),
    writeFile(path.join(OUT_DIR, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`),
  ]);

  console.log(
    `Wrote ${venues.length} venues and ${allEvents.length} synced events to public/data/.`
  );
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
