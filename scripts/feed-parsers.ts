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
 * Parses SpotHopper venue event sections (<section><div class="item row">...<h2>Title</h2><h3>Weekday Month DDth</h3>...)
 * such as Avogadro's Number's live shows schedule.
 */
export function parseSpotHopperEvents(
  html: string,
  venueId: string,
  sourceUrl: string,
  windowStartISO: string,
  windowEndISO: string
): SyncedEvent[] {
  const startYear = Number(windowStartISO.slice(0, 4));
  const startMonth = Number(windowStartISO.slice(5, 7));

  const sectionRe = /<section[^>]*>\s*<div class="item row">([\s\S]*?)<\/section>/gi;
  const dateRe =
    /(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s+([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/i;

  const results: SyncedEvent[] = [];
  let match: RegExpExecArray | null;

  while ((match = sectionRe.exec(html)) !== null) {
    const block = match[1];
    if (!block.includes('data-event-id')) continue;

    const titleMatch = block.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
    const dateMatch = block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
    if (!titleMatch || !dateMatch) continue;

    const title = cleanText(titleMatch[1]);
    const dateText = cleanText(dateMatch[1]);
    const dm = dateText.match(dateRe);
    if (!title || !dm) continue;

    const monthNum = MONTH_INDEX[dm[1].toLowerCase()];
    const dayNum = Number(dm[2]);
    if (!monthNum || dayNum < 1 || dayNum > 31) continue;

    let year = dm[3] ? Number(dm[3]) : startYear;
    if (!dm[3] && startMonth >= 11 && monthNum <= 4) {
      year = startYear + 1;
    }

    const dateISO = `${year}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    if (dateISO < windowStartISO || dateISO > windowEndISO) continue;

    // Extract paragraph text for closure / time hints
    const paragraphs = [...block.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((p) => cleanText(p[1]))
      .filter(Boolean);
    const desc = paragraphs.join(' · ').slice(0, 280);

    const isClosed = /\bclosed\b/i.test(desc) || /\bclosed\b/i.test(title);
    const earlyCloseMatch = desc.match(/closing\s+early\s+at\s+(\d{1,2})(?::(\d{2}))?\s*pm/i);
    const rangeMatches = [
      ...desc.matchAll(/(\d{1,2})(?::(\d{2}))?\s*[-–]\s*(\d{1,2})(?::(\d{2}))?\s*pm/gi),
    ];

    const timeSlots: Array<{ allDay: boolean; start: string; end: string }> = [];

    if (isClosed) {
      timeSlots.push({ allDay: true, start: '00:00', end: '24:00' });
    } else if (earlyCloseMatch) {
      const closeHour = (Number(earlyCloseMatch[1]) % 12) + 12;
      const closeMin = earlyCloseMatch[2] ?? '00';
      timeSlots.push({
        allDay: false,
        start: `${String(closeHour).padStart(2, '0')}:${closeMin}`,
        end: '24:00',
      });
    } else if (/third\s+sunday\s+at\s+3/i.test(desc)) {
      timeSlots.push({ allDay: false, start: '15:00', end: '17:30' });
    } else if (rangeMatches.length > 0) {
      for (const rm of rangeMatches) {
        const sh = (Number(rm[1]) % 12) + 12;
        const sm = rm[2] ?? '00';
        const eh = (Number(rm[3]) % 12) + 12;
        const em = rm[4] ?? '00';
        timeSlots.push({
          allDay: false,
          start: `${String(sh).padStart(2, '0')}:${sm}`,
          end: `${String(eh).padStart(2, '0')}:${em}`,
        });
      }
    } else {
      timeSlots.push({ allDay: false, start: '19:00', end: '22:00' });
    }

    // SpotHopper "Shows" pages list live music, cabaret, open mic, and closures — default to conflict
    const rawImpact = classifyEventImpact(title, desc, ['Live Music']);
    const impact = rawImpact === 'food_truck' || rawImpact === 'mtg_event' ? rawImpact : 'conflict';

    for (const slot of timeSlots) {
      results.push({
        venueId,
        title,
        date: dateISO,
        start: slot.start,
        end: slot.end,
        allDay: slot.allDay,
        impact,
        source: 'feed',
        url: sourceUrl,
        ...(desc ? { description: desc } : {}),
      });
    }
  }

  return deduplicateFeedEvents(results);
}

const WEEKDAY_INDEX: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function parse12HourClock(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i);
  if (!m) return null;
  let h = Number(m[1]) % 12;
  if (m[3].toLowerCase() === 'pm') h += 12;
  const min = m[2] ?? '00';
  return `${String(h).padStart(2, '0')}:${min}`;
}

function addHoursHHMM(hhmm: string, hours: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const total = Math.min(1440, h * 60 + m + hours * 60);
  if (total === 1440) return '24:00';
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * Parses Eventbrite organizer pages (<section ...eventCardDetails...>).
 * Resolves relative date strings ("Today", "Tomorrow", "Tuesday", "Sun, Dec 20") relative to todayISO in Mountain Time.
 */
export function parseEventbriteOrganizerHtml(
  html: string,
  venueId: string,
  todayISO: string,
  windowStartISO: string,
  windowEndISO: string
): SyncedEvent[] {
  const results: SyncedEvent[] = [];
  const cards = [...html.matchAll(/<section[^>]+eventCardDetails[^>]*>([\s\S]*?)<\/section>/gi)];
  const [todayY, todayM, todayD] = todayISO.split('-').map(Number);
  const todayDow = new Date(Date.UTC(todayY, todayM - 1, todayD)).getUTCDay();

  for (const cm of cards) {
    const block = cm[1];
    const rawHref = block.match(/href="([^"]+)"/i)?.[1];
    const title = cleanText(block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i)?.[1] ?? '');
    if (!title) continue;

    const paragraphs = [...block.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((p) => cleanText(p[1]))
      .filter(Boolean);

    const dateLine = paragraphs.find((p) => /•/.test(p));
    if (!dateLine) continue;

    const [datePartRaw, timePartRaw] = dateLine.split('•').map((s) => s.trim());
    if (!datePartRaw || !timePartRaw) continue;

    const timeMatch = timePartRaw.match(/(\d{1,2}(?::\d{2})?\s*(?:AM|PM))/i);
    const start = timeMatch ? parse12HourClock(timeMatch[1]) : null;
    if (!start) continue;
    const end = addHoursHHMM(start, 2);

    let dateISO: string | null = null;
    if (/^today$/i.test(datePartRaw)) {
      dateISO = todayISO;
    } else if (/^tomorrow$/i.test(datePartRaw)) {
      dateISO = addDaysISO(todayISO, 1);
    } else if (WEEKDAY_INDEX[datePartRaw.toLowerCase()] !== undefined) {
      const targetDow = WEEKDAY_INDEX[datePartRaw.toLowerCase()];
      const diff = (targetDow - todayDow + 7) % 7 || 7;
      dateISO = addDaysISO(todayISO, diff);
    } else {
      const md = datePartRaw.match(/([A-Za-z]+)\s+(\d{1,2})(?:,?\s+(\d{4}))?/);
      if (md && MONTH_INDEX[md[1].toLowerCase()]) {
        const monthNum = MONTH_INDEX[md[1].toLowerCase()];
        const dayNum = Number(md[2]);
        let year = md[3] ? Number(md[3]) : todayY;
        if (!md[3] && todayM >= 11 && monthNum <= 4) year = todayY + 1;
        dateISO = `${year}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      }
    }

    if (!dateISO || dateISO < windowStartISO || dateISO > windowEndISO) continue;

    let url: string | undefined;
    if (rawHref) {
      try {
        url = new URL(rawHref, 'https://www.eventbrite.com').toString();
      } catch {
        url = undefined;
      }
    }

    const impact = classifyEventImpact(title, '', []);
    results.push({
      venueId,
      title,
      date: dateISO,
      start,
      end,
      allDay: false,
      impact,
      source: 'feed',
      ...(url ? { url } : {}),
    });
  }

  return deduplicateFeedEvents(results);
}

/**
 * Parses WordPress Modern Events Calendar (MEC) RSS feeds (e.g., Verboten Brewing),
 * supporting optional locationFilter for multi-location breweries.
 */
export function parseMecRssFeed(
  xml: string,
  venueId: string,
  windowStartISO: string,
  windowEndISO: string,
  locationFilter?: string
): SyncedEvent[] {
  const results: SyncedEvent[] = [];
  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];

  for (const item of items) {
    const title = cleanText(item.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '');
    const link = cleanText(item.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? '');
    const startDate = cleanText(item.match(/<mec:startDate>([\s\S]*?)<\/mec:startDate>/i)?.[1] ?? '');
    const startHourRaw = cleanText(item.match(/<mec:startHour>([\s\S]*?)<\/mec:startHour>/i)?.[1] ?? '');
    const endHourRaw = cleanText(item.match(/<mec:endHour>([\s\S]*?)<\/mec:endHour>/i)?.[1] ?? '');
    const location = cleanText(item.match(/<mec:location>([\s\S]*?)<\/mec:location>/i)?.[1] ?? '');
    const category = cleanText(item.match(/<mec:category>([\s\S]*?)<\/mec:category>/i)?.[1] ?? '');
    const desc = cleanText(
      (item.match(/<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>/i)?.[1] ??
        item.match(/<description>([\s\S]*?)<\/description>/i)?.[1] ??
        '')
    ).slice(0, 280);

    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) continue;
    if (startDate < windowStartISO || startDate > windowEndISO) continue;
    if (locationFilter && !location.toLowerCase().includes(locationFilter.toLowerCase())) {
      continue;
    }

    const start = parse12HourClock(startHourRaw) ?? '18:00';
    let end = parse12HourClock(endHourRaw);
    if (!end || end <= start) {
      end = addHoursHHMM(start, 2);
    }

    const impact = classifyEventImpact(title, desc, category ? [category] : []);
    results.push({
      venueId,
      title,
      date: startDate,
      start,
      end,
      allDay: false,
      impact,
      source: 'feed',
      ...(link && /^https?:\/\//.test(link) ? { url: link } : {}),
      ...(desc ? { description: desc } : {}),
    });
  }

  return deduplicateFeedEvents(results);
}

/**
 * Parses Stodgy Brewing's static /events/ page Featured Events ("Title" followed by "Weekday, MM/DD: H:MM PM - H:MM PM").
 */
export function parseStodgyEventsHtml(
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
    .map((l) => cleanText(l))
    .filter(Boolean);

  const featuredDateRe =
    /^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s*(\d{1,2})\/(\d{1,2}):\s*(\d{1,2}:\d{2}\s*[AP]M)\s*-\s*(\d{1,2}:\d{2}\s*[AP]M)$/i;

  const results: SyncedEvent[] = [];

  for (let i = 1; i < lines.length; i++) {
    const m = lines[i].match(featuredDateRe);
    if (!m) continue;
    const title = lines[i - 1];
    if (!title || /^featured events$/i.test(title)) continue;

    const monthNum = Number(m[1]);
    const dayNum = Number(m[2]);
    let year = startYear;
    if (startMonth >= 11 && monthNum <= 4) year = startYear + 1;

    const dateISO = `${year}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    if (dateISO < windowStartISO || dateISO > windowEndISO) continue;

    const start = parse12HourClock(m[3]);
    const end = parse12HourClock(m[4]);
    if (!start || !end) continue;

    const desc = lines[i + 1] && !featuredDateRe.test(lines[i + 1]) ? lines[i + 1].slice(0, 280) : '';
    const impact = classifyEventImpact(title, desc, []);

    results.push({
      venueId,
      title,
      date: dateISO,
      start,
      end,
      allDay: false,
      impact,
      source: 'feed',
      url: sourceUrl,
      ...(desc ? { description: desc } : {}),
    });
  }

  return deduplicateFeedEvents(results);
}

/**
 * Parses New Belgium Brewing's Fort Collins page (EventsCarouselModule for Upcoming Events + Food Trucks,
 * plus the ADJUSTED HOURS holiday closure block).
 */
export function parseNewBelgiumEvents(
  html: string,
  venueId: string,
  sourceUrl: string,
  windowStartISO: string,
  windowEndISO: string
): SyncedEvent[] {
  const results: SyncedEvent[] = [];
  const startYear = Number(windowStartISO.slice(0, 4));
  const startMonth = Number(windowStartISO.slice(5, 7));

  const dateLineRe =
    /(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s+([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/i;

  // 1. Carousels (Upcoming Events + Upcoming Food Trucks)
  const carousels = [...html.matchAll(/data-component="EventsCarouselModule"[\s\S]*?<\/ul>/gi)];
  for (const cm of carousels) {
    const block = cm[0];
    const heading = cleanText(block.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i)?.[1] ?? '');
    const isFoodTruckCarousel = /food\s*trucks?/i.test(heading);

    const slides = [...block.matchAll(/<li class="glide__slide"[\s\S]*?<\/li>/gi)];
    for (const sm of slides) {
      const slide = sm[0];
      const dateRaw = cleanText(slide.match(/class="date[^"]*"[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? '');
      const title = cleanText(slide.match(/class="[^"]*header-title[^"]*"[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? '');
      const details = cleanText(slide.match(/class="slide__details"[^>]*>([\s\S]*?)<\/div>/i)?.[1] ?? '').slice(0, 280);

      const dm = dateRaw.match(dateLineRe);
      if (!dm || !title) continue;

      const monthNum = MONTH_INDEX[dm[1].toLowerCase()];
      const dayNum = Number(dm[2]);
      if (!monthNum || dayNum < 1 || dayNum > 31) continue;

      let year = dm[3] ? Number(dm[3]) : startYear;
      if (!dm[3] && startMonth >= 11 && monthNum <= 4) {
        year = startYear + 1;
      }

      const dateISO = `${year}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      if (dateISO < windowStartISO || dateISO > windowEndISO) continue;

      if (isFoodTruckCarousel) {
        if (/\bno\s+food\s*truck\b/i.test(title)) continue;
        const isClosed = /\bclosed\b/i.test(title);
        results.push({
          venueId,
          title,
          date: dateISO,
          start: isClosed ? '00:00' : '12:00',
          end: isClosed ? '24:00' : '19:30',
          allDay: isClosed,
          impact: isClosed ? 'conflict' : 'food_truck',
          source: 'feed',
          url: sourceUrl,
          ...(details ? { description: details } : {}),
        });
        continue;
      }

      // Parse time range inside details (e.g., "6:30-8pm" or "12pm - 5pm")
      let start = '17:00';
      let end = '20:00';
      const rangeMatch = details.match(
        /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*[-–]\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i
      );
      if (rangeMatch) {
        const endPeriod = rangeMatch[6].toLowerCase();
        const startPeriod = (rangeMatch[3] ?? endPeriod).toLowerCase();
        let sh = Number(rangeMatch[1]) % 12;
        if (startPeriod === 'pm') sh += 12;
        let eh = Number(rangeMatch[4]) % 12;
        if (endPeriod === 'pm') eh += 12;
        const smStr = rangeMatch[2] ?? '00';
        const emStr = rangeMatch[5] ?? '00';
        start = `${String(sh).padStart(2, '0')}:${smStr}`;
        end = `${String(eh).padStart(2, '0')}:${emStr}`;
      }

      const impact = classifyEventImpact(title, details, []);
      results.push({
        venueId,
        title,
        date: dateISO,
        start,
        end,
        allDay: false,
        impact,
        source: 'feed',
        url: sourceUrl,
        ...(details ? { description: details } : {}),
      });
    }
  }

  // 2. Adjusted Hours block (e.g., "December 24 & 25: CLOSED", "December 31: Open 12-6pm")
  const adjMatch = html.match(/ADJUSTED HOURS<\/h3>([\s\S]*?)<\/accessibility-caption>/i);
  if (adjMatch) {
    const lines = [...adjMatch[1].matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => cleanText(m[1]))
      .filter(Boolean);

    for (const line of lines) {
      const m = line.match(/^([A-Za-z]+)\s+(\d{1,2})(?:\s*(?:&|and|-)\s*(\d{1,2}))?\s*:\s*(.+)$/i);
      if (!m) continue;
      const monthNum = MONTH_INDEX[m[1].toLowerCase()];
      if (!monthNum) continue;
      const days = [Number(m[2])];
      if (m[3]) days.push(Number(m[3]));
      const statusText = m[4].trim();

      let year = startYear;
      if (startMonth >= 11 && monthNum <= 4) year = startYear + 1;

      for (const dayNum of days) {
        const dateISO = `${year}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
        if (dateISO < windowStartISO || dateISO > windowEndISO) continue;

        if (/closed/i.test(statusText)) {
          results.push({
            venueId,
            title: 'Closed (Holiday / Adjusted Hours)',
            date: dateISO,
            start: '00:00',
            end: '24:00',
            allDay: true,
            impact: 'conflict',
            source: 'feed',
            url: sourceUrl,
          });
        } else {
          const earlyMatch = statusText.match(/-\s*(\d{1,2})(?::(\d{2}))?\s*pm/i);
          if (earlyMatch) {
            const closeH = (Number(earlyMatch[1]) % 12) + 12;
            const closeM = earlyMatch[2] ?? '00';
            results.push({
              venueId,
              title: `Early Close (${statusText})`,
              date: dateISO,
              start: `${String(closeH).padStart(2, '0')}:${closeM}`,
              end: '24:00',
              allDay: false,
              impact: 'conflict',
              source: 'feed',
              url: sourceUrl,
            });
          }
        }
      }
    }
  }

  return deduplicateFeedEvents(results);
}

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
    if (!truckName || dateLineRe.test(truckName) || /\bno\s+food\s*truck\b/i.test(truckName)) {
      continue;
    }

    const isClosed = /\bclosed\b/i.test(truckName);
    results.push({
      venueId,
      title: truckName,
      date: dateISO,
      start: isClosed ? '00:00' : '12:00',
      end: isClosed ? '24:00' : '20:30',
      allDay: isClosed,
      impact: isClosed ? 'conflict' : 'food_truck',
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
