import {
  formatTime12Hour,
  normalizeInterval,
  type EvaluatedEvent,
  type VenueEvaluation,
} from './availability';
import type { DayHours, EventImpact } from './schema';

export interface TimelineRange {
  startMin: number; // e.g., 960 (4:00 PM)
  endMin: number; // e.g., 1440 (12:00 AM)
  ticks: Array<{ minute: number; pct: number; label: string }>;
}

export interface TimelineSegment {
  leftPct: number;
  widthPct: number;
  kind: 'open' | EventImpact;
  label: string;
}

export interface VenueTimelineModel {
  range: TimelineRange;
  requestLeftPct: number;
  requestWidthPct: number;
  openSegment: TimelineSegment | null;
  eventSegments: TimelineSegment[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function shortHourLabel(minute: number): string {
  const m = ((minute % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  if (h24 === 0) return '12a';
  if (h24 === 12) return '12p';
  return h24 > 12 ? `${h24 - 12}p` : `${h24}a`;
}

/**
 * Computes a clean, human-readable horizontal scale around the requested play window
 * (typically 1 hour before start to 1 hour after end, at least 6 hours wide, on whole-hour ticks).
 */
export function computeTimelineRange(reqStart: string, reqEnd: string): TimelineRange {
  const [rawStart, rawEnd] = normalizeInterval(reqStart, reqEnd);
  let startMin = Math.floor((rawStart - 60) / 60) * 60;
  let endMin = Math.ceil((rawEnd + 60) / 60) * 60;

  // Ensure at least a 6-hour span for visual rhythm
  while (endMin - startMin < 360) {
    startMin -= 60;
    if (endMin - startMin < 360) endMin += 60;
  }

  startMin = Math.max(420, startMin); // 7 AM earliest
  endMin = Math.min(1620, endMin); // 3 AM latest

  const span = endMin - startMin;
  const step = span <= 480 ? 120 : 180; // 2h ticks for <=8h spans, 3h ticks otherwise
  const ticks: TimelineRange['ticks'] = [];

  for (let t = startMin; t <= endMin; t += step) {
    ticks.push({
      minute: t,
      pct: ((t - startMin) / span) * 100,
      label: shortHourLabel(t),
    });
  }
  if (ticks[ticks.length - 1]?.minute !== endMin) {
    ticks.push({ minute: endMin, pct: 100, label: shortHourLabel(endMin) });
  }

  return { startMin, endMin, ticks };
}

function toSegment(
  intervalStart: number,
  intervalEnd: number,
  range: TimelineRange,
  kind: TimelineSegment['kind'],
  label: string
): TimelineSegment | null {
  const s = clamp(intervalStart, range.startMin, range.endMin);
  const e = clamp(intervalEnd, range.startMin, range.endMin);
  if (e <= s) return null;
  const span = range.endMin - range.startMin;
  return {
    leftPct: ((s - range.startMin) / span) * 100,
    widthPct: Math.max(1.5, ((e - s) / span) * 100),
    kind,
    label,
  };
}

export function buildVenueTimeline(
  dayHours: DayHours,
  events: EvaluatedEvent[],
  reqStart: string,
  reqEnd: string
): VenueTimelineModel {
  const range = computeTimelineRange(reqStart, reqEnd);
  const [rs, re] = normalizeInterval(reqStart, reqEnd);
  const span = range.endMin - range.startMin;

  const requestLeftPct = ((clamp(rs, range.startMin, range.endMin) - range.startMin) / span) * 100;
  const requestRightPct = ((clamp(re, range.startMin, range.endMin) - range.startMin) / span) * 100;
  const requestWidthPct = Math.max(2, requestRightPct - requestLeftPct);

  let openSegment: TimelineSegment | null = null;
  if (dayHours) {
    const [os, oe] = normalizeInterval(dayHours.open, dayHours.close);
    openSegment = toSegment(
      os,
      oe,
      range,
      'open',
      `Open ${formatTime12Hour(dayHours.open)}–${formatTime12Hour(dayHours.close)}`
    );
  }

  const eventSegments: TimelineSegment[] = [];
  for (const ev of events) {
    if (ev.impact === 'info') continue;
    const [es, ee] = ev.allDay
      ? [range.startMin, range.endMin]
      : normalizeInterval(ev.start, ev.end);
    const seg = toSegment(
      es,
      ee,
      range,
      ev.impact,
      `${ev.title} (${ev.allDay ? 'All day' : `${formatTime12Hour(ev.start)}–${formatTime12Hour(ev.end)}`})`
    );
    if (seg) eventSegments.push(seg);
  }

  return {
    range,
    requestLeftPct,
    requestWidthPct,
    openSegment,
    eventSegments,
  };
}

export function buildPodPitch(evaluation: VenueEvaluation, dateStr: string, start: string, end: string): string {
  const { venue, dayHours, allEventsOnDate, liveFeedVerified } = evaluation;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(Date.UTC(y, m - 1, d)));

  const details: string[] = [];
  if (dayHours) details.push(`open till ${formatTime12Hour(dayHours.close)}`);
  if (venue.mtgProfile.tableSize === 'spacious') details.push('spacious tables');
  if (liveFeedVerified) details.push('live calendar clear');

  const truck = allEventsOnDate.find((e) => e.impact === 'food_truck');
  if (truck) details.push(`food truck: ${truck.title}`);

  const mtg = allEventsOnDate.find((e) => e.impact === 'mtg_event');
  if (mtg) details.push(mtg.title);

  const link = `https://nocomtg.com/?mode=venue&venue=${encodeURIComponent(venue.id)}`;
  return `Commander at ${venue.name} (${venue.neighborhood}) — ${dateLabel}, ${formatTime12Hour(start)}–${formatTime12Hour(end)} (${details.join(' · ')})\n${link}`;
}
