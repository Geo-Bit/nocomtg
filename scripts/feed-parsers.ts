import ical, { type VEvent } from 'node-ical';
import { classifyEventImpact } from '../src/lib/classifier';
import type { SyncedEvent } from '../src/lib/schema';

export const DENVER_TZ = 'America/Denver';

interface DenverParts {
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
}

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: DENVER_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: DENVER_TZ,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function toDenverParts(dt: Date): DenverParts {
  const date = dateFormatter.format(dt);
  let time = timeFormatter.format(dt);
  if (time.startsWith('24:')) {
    time = `00:${time.slice(3)}`;
  }
  return { date, time };
}

export function cleanText(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#039;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractCategories(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.flatMap((item) =>
      typeof item === 'string'
        ? item.split(',').map((s) => s.trim())
        : typeof item === 'object' && item !== null && 'name' in item
          ? [String((item as { name: unknown }).name)]
          : []
    );
  }
  if (typeof raw === 'string') {
    return raw.split(',').map((s) => s.trim());
  }
  return [];
}

function normalizeUrl(raw: unknown): string | undefined {
  if (typeof raw === 'string' && /^https?:\/\//i.test(raw.trim())) {
    return raw.trim();
  }
  if (raw && typeof raw === 'object' && 'val' in raw) {
    const val = (raw as { val: unknown }).val;
    if (typeof val === 'string' && /^https?:\/\//i.test(val.trim())) {
      return val.trim();
    }
  }
  return undefined;
}

export function toUtcParts(dt: Date): DenverParts {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const mm = String(dt.getUTCMinutes()).padStart(2, '0');
  return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}` };
}

function buildEventRecordFromParts(
  venueId: string,
  title: string,
  startParts: DenverParts,
  endParts: DenverParts | undefined,
  allDay: boolean,
  description: string,
  categories: string[],
  url: string | undefined,
  windowStartISO: string,
  windowEndISO: string
): SyncedEvent | null {
  const cleanedTitle = cleanText(title);
  if (!cleanedTitle) return null;

  if (startParts.date < windowStartISO || startParts.date > windowEndISO) {
    return null;
  }

  let start = startParts.time;
  let end = '23:59';

  if (allDay) {
    start = '00:00';
    end = '24:00';
  } else if (endParts) {
    end = endParts.time === '00:00' ? '24:00' : endParts.time;
  }

  const cleanedDesc = cleanText(description).slice(0, 280);
  const impact = classifyEventImpact(cleanedTitle, cleanedDesc, categories);

  return {
    venueId,
    title: cleanedTitle,
    date: startParts.date,
    start,
    end,
    allDay,
    impact,
    source: 'feed',
    ...(url ? { url } : {}),
    ...(cleanedDesc ? { description: cleanedDesc } : {}),
  };
}

function buildEventRecord(
  venueId: string,
  title: string,
  startDate: Date,
  endDate: Date | undefined,
  allDay: boolean,
  description: string,
  categories: string[],
  url: string | undefined,
  windowStartISO: string,
  windowEndISO: string
): SyncedEvent | null {
  const startParts = toDenverParts(startDate);
  let endParts: DenverParts | undefined;
  if (!allDay) {
    const resolvedEnd =
      endDate && !Number.isNaN(endDate.getTime()) && endDate > startDate
        ? endDate
        : new Date(startDate.getTime() + 2 * 60 * 60 * 1000);
    endParts = toDenverParts(resolvedEnd);
  }
  return buildEventRecordFromParts(
    venueId,
    title,
    startParts,
    endParts,
    allDay,
    description,
    categories,
    url,
    windowStartISO,
    windowEndISO
  );
}

export function parseIcsEvents(
  icsText: string,
  venueId: string,
  windowStart: Date,
  windowEnd: Date
): SyncedEvent[] {
  const parsed = ical.sync.parseICS(icsText);
  const windowStartISO = toDenverParts(windowStart).date;
  const windowEndISO = toDenverParts(windowEnd).date;
  const results: SyncedEvent[] = [];

  for (const item of Object.values(parsed)) {
    if (!item || item.type !== 'VEVENT') continue;
    const ev = item as VEvent & { datetype?: string; categories?: unknown };
    if (!ev.start) continue;

    const baseTitle = typeof ev.summary === 'string' ? ev.summary : '';
    const baseDesc = typeof ev.description === 'string' ? ev.description : '';
    const categories = extractCategories(ev.categories);
    const url = normalizeUrl(ev.url);
    const allDay = ev.datetype === 'date';
    const durationMs =
      ev.end && ev.end > ev.start ? ev.end.getTime() - ev.start.getTime() : 2 * 60 * 60 * 1000;

    if (ev.rrule) {
      const rruleTz = ev.rrule.options.tzid;
      const occurrences = ev.rrule.between(windowStart, windowEnd, true);
      const exdates = new Set<string>();
      if (ev.exdate) {
        for (const ex of Object.values(ev.exdate)) {
          if (ex instanceof Date) {
            exdates.add(toDenverParts(ex).date);
          }
        }
      }

      for (const occStart of occurrences) {
        // When RRULE has a TZID (e.g. America/Denver), rrule.between() stores floating
        // wall-clock local time inside the Date's UTC fields rather than a true UTC instant.
        const occIsWallClock = Boolean(rruleTz);
        const occDateKey = occIsWallClock ? toUtcParts(occStart).date : toDenverParts(occStart).date;
        if (exdates.has(occDateKey)) continue;

        const override = ev.recurrences?.[occDateKey] as (VEvent & { datetype?: string }) | undefined;
        if (override?.start) {
          const record = buildEventRecord(
            venueId,
            typeof override.summary === 'string' ? override.summary : baseTitle,
            override.start,
            override.end ?? new Date(override.start.getTime() + durationMs),
            override.datetype === 'date',
            typeof override.description === 'string' ? override.description : baseDesc,
            categories,
            normalizeUrl(override.url) ?? url,
            windowStartISO,
            windowEndISO
          );
          if (record) results.push(record);
          continue;
        }

        if (occIsWallClock) {
          const occEnd = new Date(occStart.getTime() + durationMs);
          const record = buildEventRecordFromParts(
            venueId,
            baseTitle,
            toUtcParts(occStart),
            allDay ? undefined : toUtcParts(occEnd),
            allDay,
            baseDesc,
            categories,
            url,
            windowStartISO,
            windowEndISO
          );
          if (record) results.push(record);
        } else {
          const record = buildEventRecord(
            venueId,
            baseTitle,
            occStart,
            new Date(occStart.getTime() + durationMs),
            allDay,
            baseDesc,
            categories,
            url,
            windowStartISO,
            windowEndISO
          );
          if (record) results.push(record);
        }
      }
    } else {
      const record = buildEventRecord(
        venueId,
        baseTitle,
        ev.start,
        ev.end,
        allDay,
        baseDesc,
        categories,
        url,
        windowStartISO,
        windowEndISO
      );
      if (record) results.push(record);
    }
  }

  return deduplicateFeedEvents(results);
}

interface TribeEventPayload {
  events?: Array<{
    title?: string;
    description?: string;
    url?: string;
    start_date?: string;
    end_date?: string;
    all_day?: boolean;
    categories?: Array<{ name?: string }>;
  }>;
}

export function parseTribeEventsJson(
  payload: TribeEventPayload,
  venueId: string,
  windowStartISO: string,
  windowEndISO: string
): SyncedEvent[] {
  const results: SyncedEvent[] = [];
  for (const ev of payload.events ?? []) {
    if (!ev.start_date || !ev.title) continue;
    const startDt = new Date(ev.start_date.replace(' ', 'T'));
    const endDt = ev.end_date ? new Date(ev.end_date.replace(' ', 'T')) : undefined;
    if (Number.isNaN(startDt.getTime())) continue;

    const record = buildEventRecord(
      venueId,
      ev.title,
      startDt,
      endDt,
      Boolean(ev.all_day),
      ev.description ?? '',
      extractCategories(ev.categories),
      normalizeUrl(ev.url),
      windowStartISO,
      windowEndISO
    );
    if (record) results.push(record);
  }
  return deduplicateFeedEvents(results);
}

interface SquarespacePayload {
  upcoming?: SquarespaceItem[];
  items?: SquarespaceItem[];
}

interface SquarespaceItem {
  title?: string;
  excerpt?: string;
  body?: string;
  fullUrl?: string;
  startDate?: number;
  endDate?: number;
  categories?: string[];
}

export function parseSquarespaceJson(
  payload: SquarespacePayload,
  venueId: string,
  baseWebsite: string,
  windowStartISO: string,
  windowEndISO: string
): SyncedEvent[] {
  const items = payload.upcoming ?? payload.items ?? [];
  const results: SyncedEvent[] = [];

  for (const item of items) {
    if (!item.startDate || !item.title) continue;
    const startDt = new Date(item.startDate);
    const endDt = item.endDate ? new Date(item.endDate) : undefined;
    if (Number.isNaN(startDt.getTime())) continue;

    let url: string | undefined;
    if (item.fullUrl) {
      try {
        url = new URL(item.fullUrl, baseWebsite).toString();
      } catch {
        url = undefined;
      }
    }

    const record = buildEventRecord(
      venueId,
      item.title,
      startDt,
      endDt,
      false,
      item.excerpt ?? item.body ?? '',
      extractCategories(item.categories),
      url,
      windowStartISO,
      windowEndISO
    );
    if (record) results.push(record);
  }

  return deduplicateFeedEvents(results);
}

export function deduplicateFeedEvents(events: SyncedEvent[]): SyncedEvent[] {
  const seen = new Set<string>();
  const out: SyncedEvent[] = [];
  for (const ev of events) {
    const key = `${ev.venueId}|${ev.date}|${ev.start}|${ev.title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(ev);
  }
  return out.sort((a, b) =>
    a.date !== b.date ? a.date.localeCompare(b.date) : a.start.localeCompare(b.start)
  );
}
