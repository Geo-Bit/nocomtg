import { evaluateVenueAvailability } from './availability';
import type { FeedSyncEntry, SyncedEvent, Venue } from './schema';
import { addDaysISO } from './urlState';

export interface DayPulseItem {
  date: string; // YYYY-MM-DD
  weekdayShort: string; // Mon, Tue...
  dayNum: string; // 12, 13...
  isToday: boolean;
  clearCount: number;
  checkCount: number;
  openCount: number; // clear + check
  totalCount: number;
}

export function computeWeekPulse(
  venues: Venue[],
  events: SyncedEvent[],
  feeds: Record<string, FeedSyncEntry> | undefined,
  startDateISO: string,
  start: string,
  end: string,
  days = 7
): DayPulseItem[] {
  const out: DayPulseItem[] = [];

  for (let i = 0; i < days; i++) {
    const date = addDaysISO(startDateISO, i);
    const [y, m, d] = date.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const weekdayShort = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      weekday: 'short',
    }).format(dt);

    let clearCount = 0;
    let checkCount = 0;

    for (const venue of venues) {
      const ev = evaluateVenueAvailability(venue, events, feeds?.[venue.id], {
        date,
        start,
        end,
      });
      if (ev.bucket === 'clear') clearCount++;
      else if (ev.bucket === 'check') checkCount++;
    }

    out.push({
      date,
      weekdayShort,
      dayNum: String(d),
      isToday: i === 0,
      clearCount,
      checkCount,
      openCount: clearCount + checkCount,
      totalCount: venues.length,
    });
  }

  return out;
}
