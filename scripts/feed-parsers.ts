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
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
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
  const cleanedTitle = cleanText(title);
  if (!cleanedTitle) return null;

  const startParts = toDenverParts(startDate);
  if (startParts.date < windowStartISO || startParts.date > windowEndISO) {
    return null;
  }

  let start = startParts.time;
  let end = '23:59';

  if (allDay) {
    start = '00:00';
    end = '24:00';
  } else {
    const resolvedEnd =
      endDate && !Number.isNaN(endDate.getTime()) && endDate > startDate
        ? endDate
        : new Date(startDate.getTime() + 2 * 60 * 60 * 1000);
    const endParts = toDenverParts(resolvedEnd);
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
      const hasRruleTz = Boolean(ev.rrule.options.tzid);
      // Pad query range by 1 day on each side to account for rrule's host-offset shift
      const paddedStart = new Date(windowStart.getTime() - 24 * 60 * 60 * 1000);
      const paddedEnd = new Date(windowEnd.getTime() + 24 * 60 * 60 * 1000);
      const occurrences = ev.rrule.between(paddedStart, paddedEnd, true);
      const exdates = new Set<string>();
      if (ev.exdate) {
        for (const ex of Object.values(ev.exdate)) {
          if (ex instanceof Date) {
            exdates.add(toDenverParts(ex).date);
          }
        }
      }

      for (const rawOcc of occurrences) {
        // rrule.js shifts TZID-aware occurrences by -getTimezoneOffset() so their UTC fields
        // match the host's local clock; adding getTimezoneOffset() restores the true UTC instant.
        const occStart = hasRruleTz
          ? new Date(rawOcc.getTime() + rawOcc.getTimezoneOffset() * 60_000)
          : rawOcc;
        const occDateKey = toDenverParts(occStart).date;
        if (exdates.has(occDateKey)) continue;

        const override = ev.recurrences?.[occDateKey] as (VEvent & { datetype?: string }) | undefined;
        const actualStart = override?.start ?? occStart;
        const actualEnd = override?.end ?? new Date(actualStart.getTime() + durationMs);

        const record = buildEventRecord(
          venueId,
          override && typeof override.summary === 'string' ? override.summary : baseTitle,
          actualStart,
          actualEnd,
          override ? override.datetype === 'date' : allDay,
          override && typeof override.description === 'string' ? override.description : baseDesc,
          categories,
          normalizeUrl(override?.url) ?? url,
          windowStartISO,
          windowEndISO
        );
        if (record) results.push(record);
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

function parseLocalOrIsoDateTime(raw: string): DenverParts | null {
  const trimmed = raw.trim();
  // Offset-less local datetime from WordPress Tribe Events (already in venue local time: America/Denver)
  const localMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::\d{2})?$/);
  if (localMatch) {
    return { date: localMatch[1], time: localMatch[2] };
  }
  // Date-only ISO string
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return { date: trimmed, time: '00:00' };
  }
  const dt = new Date(trimmed.replace(' ', 'T'));
  if (Number.isNaN(dt.getTime())) return null;
  return toDenverParts(dt);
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
    const startParts = parseLocalOrIsoDateTime(ev.start_date);
    if (!startParts) continue;
    if (startParts.date < windowStartISO || startParts.date > windowEndISO) continue;

    const cleanedTitle = cleanText(ev.title);
    if (!cleanedTitle) continue;

    const allDay = Boolean(ev.all_day);
    const endParts = ev.end_date ? parseLocalOrIsoDateTime(ev.end_date) : null;
    const start = allDay ? '00:00' : startParts.time;
    const end = allDay
      ? '24:00'
      : endParts
        ? endParts.time === '00:00'
          ? '24:00'
          : endParts.time
        : '23:59';

    const cleanedDesc = cleanText(ev.description ?? '').slice(0, 280);
    const impact = classifyEventImpact(cleanedTitle, cleanedDesc, extractCategories(ev.categories));
    const url = normalizeUrl(ev.url);

    results.push({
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
    });
  }
  return deduplicateFeedEvents(results);
}

interface JsonLdEventNode {
  '@type'?: string | string[];
  '@graph'?: JsonLdEventNode[];
  name?: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  url?: string;
}

export function parseJsonLdEvents(
  html: string,
  venueId: string,
  baseWebsite: string,
  windowStartISO: string,
  windowEndISO: string
): SyncedEvent[] {
  const results: SyncedEvent[] = [];
  const scriptRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  while ((match = scriptRe.exec(html)) !== null) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(match[1]);
    } catch {
      continue;
    }

    const queue: JsonLdEventNode[] = Array.isArray(parsed)
      ? (parsed as JsonLdEventNode[])
      : [parsed as JsonLdEventNode];

    while (queue.length > 0) {
      const node = queue.shift();
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node['@graph'])) {
        queue.push(...node['@graph']);
      }
      const types = Array.isArray(node['@type'])
        ? node['@type']
        : typeof node['@type'] === 'string'
          ? [node['@type']]
          : [];
      if (!types.some((t) => /Event$/i.test(t))) continue;
      if (!node.name || !node.startDate) continue;

      const startParts = parseLocalOrIsoDateTime(node.startDate);
      if (!startParts) continue;
      if (startParts.date < windowStartISO || startParts.date > windowEndISO) continue;

      const allDay = /^\d{4}-\d{2}-\d{2}$/.test(node.startDate.trim());
      const endParts = node.endDate ? parseLocalOrIsoDateTime(node.endDate) : null;
      const start = allDay ? '00:00' : startParts.time;
      const end = allDay
        ? '24:00'
        : endParts
          ? endParts.time === '00:00'
            ? '24:00'
            : endParts.time
          : '23:59';

      let url: string | undefined;
      if (node.url) {
        try {
          url = new URL(node.url, baseWebsite).toString();
        } catch {
          url = undefined;
        }
      }

      const cleanedTitle = cleanText(node.name);
      if (!cleanedTitle) continue;
      const cleanedDesc = cleanText(node.description ?? '').slice(0, 280);
      const impact = classifyEventImpact(cleanedTitle, cleanedDesc, []);

      results.push({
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
      });
    }
  }

  return deduplicateFeedEvents(results);
}

const MONTH_INDEX: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

/**
 * Parses clean HTML food truck schedule pages formatted as "Weekday, Month DD" followed by the truck name
 * (e.g., Zwei Brewing's food-truck.aspx). Handles Dec -> Jan year rollover cleanly.
 */
export function parseHtmlFoodTrucks(
  html: string,
  venueId: string,
  sourceUrl: string,
  windowStartISO: string,
  windowEndISO: string
): SyncedEvent[] {
  const startYear = Number(windowStartISO.slice(0, 4));
  const startMonth = Number(windowStartISO.slice(5, 7));

  const lines = html
    .replace(/<script[\s\S]*?<\/script>/gi, '\n')
    .replace(/<style[\s\S]*?<\/style>/gi, '\n')
    .replace(/<[^>]+>/g, '\n')
    .split('\n')
    .map((line) => cleanText(line))
    .filter((line) => line.length > 0);

  const dateLineRe =
    /^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s+([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/i;

  const results: SyncedEvent[] = [];

  for (let i = 0; i < lines.length - 1; i++) {
    const m = lines[i].match(dateLineRe);
    if (!m) continue;

    const monthNum = MONTH_INDEX[m[1].toLowerCase()];
    const dayNum = Number(m[2]);
    if (!monthNum || dayNum < 1 || dayNum > 31) continue;

    let year = m[3] ? Number(m[3]) : startYear;
    if (!m[3] && startMonth >= 11 && monthNum <= 2) {
      year = startYear + 1;
    }

    const dateISO = `${year}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    if (dateISO < windowStartISO || dateISO > windowEndISO) continue;

    const truckName = lines[i + 1];
    if (!truckName || dateLineRe.test(truckName) || /^no\s+food\s+truck/i.test(truckName)) {
      continue;
    }

    results.push({
      venueId,
      title: truckName,
      date: dateISO,
      start: '12:00',
      end: '20:30',
      allDay: false,
      impact: 'food_truck',
      source: 'feed',
      url: sourceUrl,
    });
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
