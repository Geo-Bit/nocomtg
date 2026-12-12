import {
  DAY_KEYS,
  type DayHours,
  type DayKey,
  type EventImpact,
  type FeedSyncEntry,
  type RecurringEvent,
  type SyncedEvent,
  type Venue,
} from './schema';

export type AvailabilityBucket = 'clear' | 'check' | 'conflict';
export type HoursStatus = 'open_full' | 'partial' | 'closes_too_early' | 'closed';

export interface PlayWindowQuery {
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  end: string; // HH:MM (may be <= start for past-midnight windows like 20:00–01:00)
}

export interface EvaluatedEvent {
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  impact: EventImpact;
  source: 'feed' | 'recurring';
  notes?: string;
  url?: string;
}

export interface VenueEvaluation {
  venue: Venue;
  bucket: AvailabilityBucket;
  hoursStatus: HoursStatus;
  dayHours: DayHours;
  playableMinutes: number;
  requestedMinutes: number;
  earlyCloseMinutes: number;
  lateOpenMinutes: number;
  overlappingEvents: EvaluatedEvent[];
  allEventsOnDate: EvaluatedEvent[];
  liveFeedVerified: boolean;
  feedError: boolean;
  reason: string;
  score: number;
}

const MAX_PARTIAL_EARLY_CLOSE_MINUTES = 60;
const MIN_PLAYABLE_OVERLAP_MINUTES = 90;

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  return Number(hStr) * 60 + Number(mStr);
}

/**
 * Converts an open/close pair into [openMin, closeMin] where closeMin > openMin.
 * Handles midnight ("24:00" or "00:00") and past-midnight closes like open "11:00", close "02:00" (-> 1560).
 */
export function normalizeInterval(start: string, end: string): [number, number] {
  const startMin = parseTimeToMinutes(start);
  let endMin = parseTimeToMinutes(end);
  if (endMin <= startMin) {
    endMin += 1440;
  }
  return [startMin, endMin];
}

export function formatTime12Hour(hhmm: string): string {
  const raw = parseTimeToMinutes(hhmm);
  const minsInDay = ((raw % 1440) + 1440) % 1440;
  const h24 = Math.floor(minsInDay / 60);
  const m = minsInDay % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return m === 0 ? `${h12}:00 ${period}` : `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatMinutesShort(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * Pure calendar math on YYYY-MM-DD so timezone offsets never shift the day-of-week.
 */
export function getDayKey(dateStr: string): DayKey {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  const map: DayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  return map[utcDay];
}

export function getWeekOfMonth(dateStr: string): number {
  const dayOfMonth = Number(dateStr.split('-')[2]);
  return Math.ceil(dayOfMonth / 7);
}

export function recurringEventMatchesDate(event: RecurringEvent, dateStr: string): boolean {
  if (event.day !== getDayKey(dateStr)) {
    return false;
  }
  if (event.weeksOfMonth && event.weeksOfMonth.length > 0) {
    return event.weeksOfMonth.includes(getWeekOfMonth(dateStr));
  }
  return true;
}

function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return Math.max(aStart, bStart) < Math.min(aEnd, bEnd);
}

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function titlesLikelySameEvent(a: string, b: string): boolean {
  const na = normalizeTitleKey(a);
  const nb = normalizeTitleKey(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  return na.includes(nb) || nb.includes(na);
}

function collectEventsForDate(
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

  const recurringMatches: EvaluatedEvent[] = venue.recurringEvents
    .filter((rec) => recurringEventMatchesDate(rec, dateStr))
    .filter((rec) => {
      const [rStart, rEnd] = normalizeInterval(rec.start, rec.end);
      // Skip recurring entry if a live feed event already represents it on this date
      return !feedEvents.some((fe) => {
        if (fe.allDay) return titlesLikelySameEvent(fe.title, rec.title);
        const [fStart, fEnd] = normalizeInterval(fe.start, fe.end);
        return (
          intervalsOverlap(rStart, rEnd, fStart, fEnd) &&
          titlesLikelySameEvent(fe.title, rec.title)
        );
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

  return [...feedEvents, ...recurringMatches].sort((a, b) => {
    if (a.allDay && !b.allDay) return -1;
    if (!a.allDay && b.allDay) return 1;
    return parseTimeToMinutes(a.start) - parseTimeToMinutes(b.start);
  });
}

export function evaluateVenueAvailability(
  venue: Venue,
  syncedEvents: SyncedEvent[],
  feedStatus: FeedSyncEntry | undefined,
  query: PlayWindowQuery
): VenueEvaluation {
  const dayKey = getDayKey(query.date);
  const dayHours = venue.hours[dayKey];
  const [reqStart, reqEnd] = normalizeInterval(query.start, query.end);
  const requestedMinutes = reqEnd - reqStart;

  const liveFeedVerified =
    venue.eventFeed.type !== 'none' && feedStatus?.status === 'ok';
  const feedError =
    venue.eventFeed.type !== 'none' && feedStatus?.status === 'error';

  const allEventsOnDate = collectEventsForDate(venue, syncedEvents, query.date);
  const overlappingEvents = allEventsOnDate.filter((ev) => {
    if (ev.allDay) return true;
    const [evStart, evEnd] = normalizeInterval(ev.start, ev.end);
    return intervalsOverlap(reqStart, reqEnd, evStart, evEnd);
  });

  // 1. Evaluate opening hours vs requested window
  let hoursStatus: HoursStatus = 'closed';
  let playableMinutes = 0;
  let earlyCloseMinutes = 0;
  let lateOpenMinutes = 0;
  let venueCloseMin = 0;

  if (dayHours) {
    const [openMin, closeMin] = normalizeInterval(dayHours.open, dayHours.close);
    venueCloseMin = closeMin;
    const overlapStart = Math.max(reqStart, openMin);
    const overlapEnd = Math.min(reqEnd, closeMin);
    playableMinutes = Math.max(0, overlapEnd - overlapStart);
    earlyCloseMinutes = Math.max(0, reqEnd - closeMin);
    lateOpenMinutes = Math.max(0, openMin - reqStart);

    if (playableMinutes === 0) {
      hoursStatus = 'closed';
    } else if (earlyCloseMinutes === 0 && lateOpenMinutes === 0) {
      hoursStatus = 'open_full';
    } else if (
      earlyCloseMinutes > MAX_PARTIAL_EARLY_CLOSE_MINUTES ||
      playableMinutes < Math.min(MIN_PLAYABLE_OVERLAP_MINUTES, requestedMinutes)
    ) {
      hoursStatus = 'closes_too_early';
    } else {
      hoursStatus = 'partial';
    }
  }

  // 2. Determine bucket & human-readable reason
  const conflictEvents = overlappingEvents.filter((e) => e.impact === 'conflict');
  const busyEvents = overlappingEvents.filter((e) => e.impact === 'busy');
  const mtgEvents = overlappingEvents.filter((e) => e.impact === 'mtg_event');

  let bucket: AvailabilityBucket;
  let reason: string;

  if (hoursStatus === 'closed') {
    bucket = 'conflict';
    reason = dayHours
      ? `Closed during your window (open ${formatTime12Hour(dayHours.open)}–${formatTime12Hour(dayHours.close)})`
      : 'Closed on this day';
  } else if (hoursStatus === 'closes_too_early') {
    bucket = 'conflict';
    reason = `Closes at ${formatTime12Hour(dayHours!.close)} (${formatMinutesShort(earlyCloseMinutes)} before your ${formatTime12Hour(query.end)} end)`;
  } else if (conflictEvents.length > 0) {
    bucket = 'conflict';
    const first = conflictEvents[0];
    const timeLabel = first.allDay
      ? 'all day'
      : `${formatTime12Hour(first.start)}–${formatTime12Hour(first.end)}`;
    reason =
      conflictEvents.length === 1
        ? `Conflict: ${first.title} (${timeLabel})`
        : `${conflictEvents.length} conflicts starting with ${first.title} (${timeLabel})`;
  } else if (hoursStatus === 'partial') {
    bucket = 'check';
    if (earlyCloseMinutes > 0) {
      reason = `Closes at ${formatTime12Hour(dayHours!.close)} (${formatMinutesShort(earlyCloseMinutes)} early)`;
    } else {
      reason = `Opens at ${formatTime12Hour(dayHours!.open)} (${formatMinutesShort(lateOpenMinutes)} after your start)`;
    }
  } else if (busyEvents.length > 0) {
    bucket = 'check';
    const first = busyEvents[0];
    reason = `Heads-up: ${first.title} overlaps — tables may be busier`;
  } else if (feedError) {
    bucket = 'check';
    reason = `Open until ${formatTime12Hour(dayHours!.close)} · Live feed unavailable — check calendar`;
  } else if (!liveFeedVerified && venue.eventConfidence === 'check_calendar') {
    bucket = 'check';
    reason = `Open until ${formatTime12Hour(dayHours!.close)} · No live feed — verify calendar`;
  } else {
    bucket = 'clear';
    const mtgNote = mtgEvents.length > 0 ? ` · ${mtgEvents[0].title}` : '';
    const verifyNote = liveFeedVerified
      ? 'Live calendar clear'
      : 'No recurring conflicts';
    reason = `Open until ${formatTime12Hour(dayHours!.close)} · ${verifyNote}${mtgNote}`;
  }

  // 3. Score for deterministic ranking inside each bucket (higher = better)
  const tableScore =
    venue.mtgProfile.tableSize === 'spacious'
      ? 30
      : venue.mtgProfile.tableSize === 'medium'
        ? 15
        : 0;
  const coverageRatio = requestedMinutes > 0 ? playableMinutes / requestedMinutes : 0;
  const feedBonus = liveFeedVerified ? 20 : 0;
  const mtgBonus = mtgEvents.length > 0 ? 10 : 0;
  const communityBonus = venue.community?.tier === 'local_favorite' ? 8 : 0;
  const lateHoursBonus = Math.min(24, Math.max(0, Math.floor((venueCloseMin - 1200) / 30))); // extra points past 8pm

  const score =
    Math.round(coverageRatio * 100) +
    tableScore +
    feedBonus +
    mtgBonus +
    communityBonus +
    lateHoursBonus;

  return {
    venue,
    bucket,
    hoursStatus,
    dayHours,
    playableMinutes,
    requestedMinutes,
    earlyCloseMinutes,
    lateOpenMinutes,
    overlappingEvents,
    allEventsOnDate,
    liveFeedVerified,
    feedError,
    reason,
    score,
  };
}

export function rankEvaluations(evaluations: VenueEvaluation[]): VenueEvaluation[] {
  return [...evaluations].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.venue.name.localeCompare(b.venue.name);
  });
}

export { DAY_KEYS };
