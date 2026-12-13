import {
  formatTime12Hour,
  getDayKey,
  normalizeInterval,
  parseTimeToMinutes,
  recurringEventMatchesDate,
  type EvaluatedEvent,
} from './availability';
import { addDaysISO } from './urlState';
import { DAY_KEYS, DAY_LABELS, type DayHours, type DayKey, type FeedSyncEntry, type SyncedEvent, type Venue } from './schema';

export type DayRecommendationTier = 'great' | 'possible' | 'avoid';
export type VenueTimePreference = 'any' | 'evening' | 'afternoon';

export interface PlaySlot {
  start: string; // HH:MM
  end: string; // HH:MM
  durationMinutes: number;
  kind: 'evening' | 'afternoon';
}

export interface VenueDayRecommendation {
  date: string; // YYYY-MM-DD
  dayKey: DayKey;
  dayHours: DayHours;
  tier: DayRecommendationTier;
  recommendedSlot: PlaySlot | null;
  summary: string;
  events: EvaluatedEvent[];
  conflicts: EvaluatedEvent[];
  busyEvents: EvaluatedEvent[];
  mtgEvents: EvaluatedEvent[];
  foodTrucks: EvaluatedEvent[];
  liveFeedVerified: boolean;
}

export interface VenueWeeklySummary {
  bestDays: DayKey[];
  avoidDays: DayKey[];
  typicalCloseRange: string;
}

const MIN_GOOD_SESSION_MINUTES = 180; // 3 hours (comfortable Commander pod)
const MIN_POSSIBLE_SESSION_MINUTES = 150; // 2.5 hours minimum for a real Commander game
const EVENING_ANCHOR_MIN = 17 * 60; // 5:00 PM
const PREFERRED_EVENING_START_MIN = 18 * 60; // 6:00 PM
const AFTERNOON_START_MIN = 12 * 60; // 12:00 PM
const AFTERNOON_END_MIN = 17 * 60; // 5:00 PM

function minutesToHHMM(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  if (totalMinutes === 1440) return '24:00';
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function titlesLikelySame(a: string, b: string): boolean {
  const na = normalizeTitleKey(a);
  const nb = normalizeTitleKey(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return Math.max(aStart, bStart) < Math.min(aEnd, bEnd);
}

function collectEventsOnDate(
  venue: Venue,
  syncedEvents: SyncedEvent[],
  dateStr: string
): EvaluatedEvent[] {
  const feedEvents: EvaluatedEvent[] = syncedEvents
    .filter((ev) => ev.venueId === venue.id && ev.date === dateStr)
    .map((ev) => ({
      title: ev.title,
      start: ev.start,
      end: ev.end,
      allDay: ev.allDay,
      impact: ev.impact,
      source: 'feed' as const,
      notes: ev.description,
      url: ev.url,
    }));

  const recurring: EvaluatedEvent[] = venue.recurringEvents
    .filter((rec) => recurringEventMatchesDate(rec, dateStr))
    .filter((rec) => {
      const [rStart, rEnd] = normalizeInterval(rec.start, rec.end);
      return !feedEvents.some((fe) => {
        if (fe.allDay) return titlesLikelySame(fe.title, rec.title);
        const [fStart, fEnd] = normalizeInterval(fe.start, fe.end);
        return intervalsOverlap(rStart, rEnd, fStart, fEnd) && titlesLikelySame(fe.title, rec.title);
      });
    })
    .map((rec) => ({
      title: rec.title,
      start: rec.start,
      end: rec.end,
      allDay: false,
      impact: rec.impact,
      source: 'recurring' as const,
      notes: rec.notes,
    }));

  return [...feedEvents, ...recurring].sort((a, b) => {
    if (a.allDay && !b.allDay) return -1;
    if (!a.allDay && b.allDay) return 1;
    return parseTimeToMinutes(a.start) - parseTimeToMinutes(b.start);
  });
}

/**
 * Subtracts blocking intervals from a base [open, close] interval and returns sorted free segments.
 */
export function subtractBlockingIntervals(
  openMin: number,
  closeMin: number,
  blocks: Array<[number, number]>
): Array<[number, number]> {
  let segments: Array<[number, number]> = [[openMin, closeMin]];
  for (const [bStart, bEnd] of blocks) {
    const next: Array<[number, number]> = [];
    for (const [sStart, sEnd] of segments) {
      if (bEnd <= sStart || bStart >= sEnd) {
        next.push([sStart, sEnd]);
      } else {
        if (bStart > sStart) next.push([sStart, bStart]);
        if (bEnd < sEnd) next.push([bEnd, sEnd]);
      }
    }
    segments = next;
  }
  return segments.filter(([s, e]) => e > s);
}

function clampPreferredSlot(
  segStart: number,
  segEnd: number,
  kind: 'evening' | 'afternoon'
): PlaySlot | null {
  if (kind === 'evening') {
    // Evening window: starts around 5-6 PM (or earlier if venue closes at 8/9 PM) and runs up to 4 hours (capped at close or midnight)
    const latestIdealEnd = Math.min(segEnd, 24 * 60); // don't suggest playing past midnight unless seg starts late
    const effectiveEnd = segEnd > 24 * 60 && segStart >= 20 * 60 ? Math.min(segEnd, segStart + 240) : latestIdealEnd;
    if (effectiveEnd <= EVENING_ANCHOR_MIN + 60) return null; // must extend past 6 PM to count as an evening slot

    let start = Math.max(segStart, PREFERRED_EVENING_START_MIN);
    // If starting at 6 PM leaves < 3.5h (e.g. closes at 9 PM), slide start earlier toward 5 PM
    if (effectiveEnd - start < 210) {
      start = Math.max(segStart, Math.min(start, Math.max(EVENING_ANCHOR_MIN, effectiveEnd - 240)));
    }
    const end = Math.min(effectiveEnd, start + 240);
    const durationMinutes = end - start;
    if (durationMinutes < MIN_POSSIBLE_SESSION_MINUTES) return null;
    return {
      start: minutesToHHMM(start),
      end: minutesToHHMM(end),
      durationMinutes,
      kind: 'evening',
    };
  }

  // Afternoon window (e.g. 12-5 PM or 1-5 PM)
  const start = Math.max(segStart, AFTERNOON_START_MIN);
  const end = Math.min(segEnd, Math.max(AFTERNOON_END_MIN, start + 240), start + 240);
  const durationMinutes = end - start;
  if (durationMinutes < MIN_POSSIBLE_SESSION_MINUTES) return null;
  return {
    start: minutesToHHMM(start),
    end: minutesToHHMM(end),
    durationMinutes,
    kind: 'afternoon',
  };
}

function pickBestSlot(
  freeSegments: Array<[number, number]>,
  venueCloseMin: number,
  dayKey: DayKey,
  preference: VenueTimePreference
): PlaySlot | null {
  const eveningCandidates = freeSegments
    .map(([s, e]) => clampPreferredSlot(s, e, 'evening'))
    .filter((slot): slot is PlaySlot => slot !== null)
    .sort((a, b) => b.durationMinutes - a.durationMinutes);

  const afternoonCandidates = freeSegments
    .map(([s, e]) => clampPreferredSlot(s, e, 'afternoon'))
    .filter((slot): slot is PlaySlot => slot !== null)
    .sort((a, b) => b.durationMinutes - a.durationMinutes);

  if (preference === 'evening') {
    return eveningCandidates[0] ?? null;
  }
  if (preference === 'afternoon') {
    return afternoonCandidates[0] ?? null;
  }

  // 'any': prefer a strong evening slot (>=3h); fall back to afternoon ONLY on weekends
  // or when the venue itself closes by 7 PM (e.g. daytime-only game stores like Gryphon Games).
  const bestEvening = eveningCandidates[0] ?? null;
  const bestAfternoon = afternoonCandidates[0] ?? null;
  if (bestEvening && bestEvening.durationMinutes >= MIN_GOOD_SESSION_MINUTES) {
    return bestEvening;
  }
  const isWeekend = dayKey === 'sat' || dayKey === 'sun';
  const isDaytimeOnlyVenue = venueCloseMin <= 19 * 60;
  if (
    bestAfternoon &&
    (isWeekend || isDaytimeOnlyVenue) &&
    (!bestEvening || bestAfternoon.durationMinutes > bestEvening.durationMinutes)
  ) {
    return bestAfternoon;
  }
  return bestEvening;
}

export function planVenueUpcomingDays(
  venue: Venue,
  syncedEvents: SyncedEvent[],
  feedStatus: FeedSyncEntry | undefined,
  startDateISO: string,
  daysCount = 14,
  preference: VenueTimePreference = 'any'
): VenueDayRecommendation[] {
  const liveFeedVerified = venue.eventFeed.type !== 'none' && feedStatus?.status === 'ok';
  const results: VenueDayRecommendation[] = [];

  for (let offset = 0; offset < daysCount; offset++) {
    const date = addDaysISO(startDateISO, offset);
    const dayKey = getDayKey(date);
    const dayHours = venue.hours[dayKey];
    const events = collectEventsOnDate(venue, syncedEvents, date);

    const conflicts = events.filter((e) => e.impact === 'conflict');
    const busyEvents = events.filter((e) => e.impact === 'busy');
    const mtgEvents = events.filter((e) => e.impact === 'mtg_event');
    const foodTrucks = events.filter((e) => e.impact === 'food_truck');

    if (!dayHours) {
      results.push({
        date,
        dayKey,
        dayHours,
        tier: 'avoid',
        recommendedSlot: null,
        summary: 'Closed',
        events,
        conflicts,
        busyEvents,
        mtgEvents,
        foodTrucks,
        liveFeedVerified,
      });
      continue;
    }

    const allDayConflict = conflicts.find((c) => c.allDay);
    if (allDayConflict) {
      results.push({
        date,
        dayKey,
        dayHours,
        tier: 'avoid',
        recommendedSlot: null,
        summary: allDayConflict.title,
        events,
        conflicts,
        busyEvents,
        mtgEvents,
        foodTrucks,
        liveFeedVerified,
      });
      continue;
    }

    const [openMin, closeMin] = normalizeInterval(dayHours.open, dayHours.close);
    const blockingIntervals = conflicts.map((c) => normalizeInterval(c.start, c.end));
    const freeSegments = subtractBlockingIntervals(openMin, closeMin, blockingIntervals);
    const slot = pickBestSlot(freeSegments, closeMin, dayKey, preference);

    if (!slot) {
      const firstConflict = conflicts[0];
      const summary = firstConflict
        ? `Blocked by ${firstConflict.title} (${formatTime12Hour(firstConflict.start)}–${formatTime12Hour(firstConflict.end)})`
        : preference === 'evening'
          ? `Closes too early for an evening pod (${formatTime12Hour(dayHours.close)})`
          : `No ${MIN_POSSIBLE_SESSION_MINUTES / 60}+ hr open window`;

      results.push({
        date,
        dayKey,
        dayHours,
        tier: 'avoid',
        recommendedSlot: null,
        summary,
        events,
        conflicts,
        busyEvents,
        mtgEvents,
        foodTrucks,
        liveFeedVerified,
      });
      continue;
    }

    // Check if any busy event overlaps the chosen slot
    const [slotStart, slotEnd] = normalizeInterval(slot.start, slot.end);
    const slotBusy = busyEvents.filter((b) => {
      if (b.allDay) return true;
      const [bs, be] = normalizeInterval(b.start, b.end);
      return intervalsOverlap(slotStart, slotEnd, bs, be);
    });

    const isStrongDuration = slot.durationMinutes >= MIN_GOOD_SESSION_MINUTES;
    const tier: DayRecommendationTier =
      isStrongDuration && slotBusy.length === 0 ? 'great' : 'possible';

    let summary: string;
    if (mtgEvents.length > 0) {
      summary = `${mtgEvents[0].title} · Open till ${formatTime12Hour(dayHours.close)}`;
    } else if (slotBusy.length > 0) {
      summary = `Open till ${formatTime12Hour(dayHours.close)} · Heads-up: ${slotBusy[0].title}`;
    } else if (conflicts.length > 0) {
      summary = `Clear ${slot.kind} window (conflict later/earlier: ${conflicts[0].title})`;
    } else if (slot.kind === 'afternoon') {
      summary = `Great ${DAY_LABELS[dayKey]} afternoon window (open till ${formatTime12Hour(dayHours.close)})`;
    } else {
      summary = liveFeedVerified
        ? `Live calendar clear · Open till ${formatTime12Hour(dayHours.close)}`
        : `No known conflicts · Open till ${formatTime12Hour(dayHours.close)}`;
    }

    results.push({
      date,
      dayKey,
      dayHours,
      tier,
      recommendedSlot: slot,
      summary,
      events,
      conflicts,
      busyEvents,
      mtgEvents,
      foodTrucks,
      liveFeedVerified,
    });
  }

  return results;
}

export function summarizeVenueWeeklyPattern(
  recommendations: VenueDayRecommendation[]
): VenueWeeklySummary {
  const byDay = new Map<DayKey, VenueDayRecommendation[]>();
  for (const rec of recommendations) {
    const list = byDay.get(rec.dayKey) ?? [];
    list.push(rec);
    byDay.set(rec.dayKey, list);
  }

  const bestDays: DayKey[] = [];
  const avoidDays: DayKey[] = [];

  for (const d of DAY_KEYS) {
    const items = byDay.get(d) ?? [];
    if (items.length === 0) continue;
    const greatCount = items.filter((i) => i.tier === 'great').length;
    const avoidCount = items.filter((i) => i.tier === 'avoid').length;
    if (greatCount >= Math.ceil(items.length / 2)) {
      bestDays.push(d);
    } else if (avoidCount === items.length) {
      avoidDays.push(d);
    }
  }

  const closes = recommendations
    .map((r) => r.dayHours)
    .filter((h): h is NonNullable<DayHours> => h !== null)
    .map((h) => normalizeInterval(h.open, h.close)[1]);

  let typicalCloseRange = 'Hours vary';
  if (closes.length > 0) {
    const minClose = Math.min(...closes);
    const maxClose = Math.max(...closes);
    const minLabel = formatTime12Hour(minutesToHHMM(minClose));
    const maxLabel = formatTime12Hour(minutesToHHMM(maxClose));
    typicalCloseRange =
      minLabel === maxLabel ? `Closes ${maxLabel}` : `Closes ${minLabel}–${maxLabel}`;
  }

  return { bestDays, avoidDays, typicalCloseRange };
}
