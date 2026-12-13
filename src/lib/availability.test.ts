import { describe, expect, it } from 'vitest';
import {
  evaluateVenueAvailability,
  formatTime12Hour,
  getDayKey,
  getWeekOfMonth,
  normalizeInterval,
  rankEvaluations,
  recurringEventMatchesDate,
} from './availability';
import type { SyncedEvent, Venue } from './schema';
import { parseFilterStateFromSearch, serializeFilterStateToSearch } from './urlState';

function makeVenue(overrides: Partial<Venue> = {}): Venue {
  return {
    id: 'test-brewery',
    name: 'Test Brewery',
    city: 'Fort Collins',
    neighborhood: 'Midtown',
    category: 'brewery',
    address: '123 College Ave, Fort Collins, CO 80525',
    mapsUrl: 'https://maps.google.com/?q=Fort+Collins',
    website: 'https://example.com',
    calendarUrl: 'https://example.com/events',
    hours: {
      mon: { open: '12:00', close: '21:00' },
      tue: { open: '12:00', close: '21:00' },
      wed: { open: '12:00', close: '22:00' },
      thu: { open: '12:00', close: '22:00' },
      fri: { open: '12:00', close: '24:00' },
      sat: { open: '11:00', close: '02:00' },
      sun: null,
    },
    mtgProfile: {
      tableSize: 'spacious',
      lighting: 'bright',
      noise: 'moderate',
      allAges: true,
      food: 'food_trucks',
      drinks: 'beer_craft',
      cost: 'purchase_expected',
      commanderNotes: 'Big communal tables in back.',
    },
    eventConfidence: 'live_feed',
    recurringEvents: [],
    eventFeed: { type: 'ics', url: 'https://example.com/events.ics' },
    lastVerified: '2026-12-12',
    ...overrides,
  };
}

describe('calendar & time helpers', () => {
  it('computes day-of-week and week-of-month without timezone drift', () => {
    expect(getDayKey('2026-12-12')).toBe('sat');
    expect(getWeekOfMonth('2026-12-12')).toBe(2);
    expect(getDayKey('2026-12-17')).toBe('thu');
    expect(getWeekOfMonth('2026-12-17')).toBe(3); // 3rd Thursday
    expect(getWeekOfMonth('2026-12-01')).toBe(1);
    expect(getWeekOfMonth('2026-12-29')).toBe(5);
  });

  it('normalizes past-midnight closing times correctly', () => {
    expect(normalizeInterval('11:00', '02:00')).toEqual([660, 1560]);
    expect(normalizeInterval('12:00', '24:00')).toEqual([720, 1440]);
    expect(formatTime12Hour('24:00')).toBe('12:00 AM');
    expect(formatTime12Hour('02:00')).toBe('2:00 AM');
    expect(formatTime12Hour('18:30')).toBe('6:30 PM');
  });

  it('matches nth-weekday-of-month recurring rules accurately', () => {
    const thirdThu = {
      title: 'Painting with a Twist',
      day: 'thu' as const,
      weeksOfMonth: [3],
      start: '18:30',
      end: '20:30',
      impact: 'conflict' as const,
    };
    expect(recurringEventMatchesDate(thirdThu, '2026-12-10')).toBe(false); // 2nd Thu
    expect(recurringEventMatchesDate(thirdThu, '2026-12-17')).toBe(true); // 3rd Thu
    expect(recurringEventMatchesDate(thirdThu, '2026-12-24')).toBe(false); // 4th Thu
  });
});

describe('evaluateVenueAvailability', () => {
  it('marks venue clear when open full window and live feed synced with no conflicts', () => {
    const venue = makeVenue();
    const res = evaluateVenueAvailability(
      venue,
      [],
      { status: 'ok', eventCount: 3 },
      { date: '2026-12-17', start: '18:00', end: '22:00' } // Thu, open 12–22
    );
    expect(res.bucket).toBe('clear');
    expect(res.hoursStatus).toBe('open_full');
    expect(res.liveFeedVerified).toBe(true);
  });

  it('keeps venue clear when only a food truck (info) or casual MTG event overlaps', () => {
    const venue = makeVenue();
    const events: SyncedEvent[] = [
      {
        venueId: 'test-brewery',
        title: 'La Piadina Food Truck',
        date: '2026-12-17',
        start: '16:00',
        end: '20:00',
        allDay: false,
        impact: 'info',
        source: 'feed',
      },
      {
        venueId: 'test-brewery',
        title: 'Casual Commander Night',
        date: '2026-12-17',
        start: '18:00',
        end: '21:30',
        allDay: false,
        impact: 'mtg_event',
        source: 'feed',
      },
    ];
    const res = evaluateVenueAvailability(
      venue,
      events,
      { status: 'ok', eventCount: 2 },
      { date: '2026-12-17', start: '18:00', end: '22:00' }
    );
    expect(res.bucket).toBe('clear');
    expect(res.overlappingEvents).toHaveLength(2);
    expect(res.reason).toContain('Casual Commander Night');
  });

  it('handles past-midnight venue hours (02:00) for late-night play windows', () => {
    const venue = makeVenue(); // Sat open 11:00–02:00
    const res = evaluateVenueAvailability(
      venue,
      [],
      { status: 'ok', eventCount: 0 },
      { date: '2026-12-12', start: '20:00', end: '01:00' }
    );
    expect(res.bucket).toBe('clear');
    expect(res.hoursStatus).toBe('open_full');
    expect(res.playableMinutes).toBe(300);
  });

  it('places venue in check when closing <= 60 min early and conflict when closing > 60 min early', () => {
    const venue = makeVenue(); // Mon open 12:00–21:00
    const partial = evaluateVenueAvailability(
      venue,
      [],
      { status: 'ok', eventCount: 0 },
      { date: '2026-12-14', start: '18:00', end: '22:00' } // 60m early
    );
    expect(partial.bucket).toBe('check');
    expect(partial.hoursStatus).toBe('partial');
    expect(partial.earlyCloseMinutes).toBe(60);

    const tooEarly = evaluateVenueAvailability(
      venue,
      [],
      { status: 'ok', eventCount: 0 },
      { date: '2026-12-14', start: '18:00', end: '23:00' } // 120m early
    );
    expect(tooEarly.bucket).toBe('conflict');
    expect(tooEarly.hoursStatus).toBe('closes_too_early');
  });

  it('marks venue conflict on closed day or when a conflict event overlaps', () => {
    const venue = makeVenue({
      recurringEvents: [
        {
          title: 'Trivia Night',
          day: 'thu',
          start: '19:00',
          end: '21:00',
          impact: 'conflict',
        },
      ],
    });

    const sundayClosed = evaluateVenueAvailability(
      venue,
      [],
      { status: 'ok', eventCount: 0 },
      { date: '2026-12-13', start: '18:00', end: '22:00' }
    );
    expect(sundayClosed.bucket).toBe('conflict');
    expect(sundayClosed.hoursStatus).toBe('closed');

    const triviaConflict = evaluateVenueAvailability(
      venue,
      [],
      { status: 'ok', eventCount: 0 },
      { date: '2026-12-17', start: '18:00', end: '22:00' }
    );
    expect(triviaConflict.bucket).toBe('conflict');
    expect(triviaConflict.reason).toContain('Trivia Night');
  });

  it('deduplicates recurring events already present in live feed', () => {
    const venue = makeVenue({
      recurringEvents: [
        {
          title: 'Trivia Night',
          day: 'thu',
          start: '19:00',
          end: '21:00',
          impact: 'conflict',
        },
      ],
    });
    const events: SyncedEvent[] = [
      {
        venueId: 'test-brewery',
        title: 'Weekly Trivia Night',
        date: '2026-12-17',
        start: '19:00',
        end: '21:00',
        allDay: false,
        impact: 'conflict',
        source: 'feed',
      },
    ];
    const res = evaluateVenueAvailability(
      venue,
      events,
      { status: 'ok', eventCount: 1 },
      { date: '2026-12-17', start: '18:00', end: '22:00' }
    );
    expect(res.overlappingEvents).toHaveLength(1);
    expect(res.overlappingEvents[0].source).toBe('feed');
  });

  it('puts unverified check_calendar venues in check and low_event_venue venues in clear', () => {
    const checkVenue = makeVenue({
      eventConfidence: 'check_calendar',
      eventFeed: { type: 'none' },
    });
    const lowRiskVenue = makeVenue({
      id: 'quiet-cafe',
      eventConfidence: 'low_event_venue',
      eventFeed: { type: 'none' },
    });

    const r1 = evaluateVenueAvailability(checkVenue, [], undefined, {
      date: '2026-12-17',
      start: '18:00',
      end: '22:00',
    });
    const r2 = evaluateVenueAvailability(lowRiskVenue, [], undefined, {
      date: '2026-12-17',
      start: '18:00',
      end: '22:00',
    });

    expect(r1.bucket).toBe('check');
    expect(r2.bucket).toBe('clear');
  });

  it('ranks live-verified spacious late venues ahead of tighter unverified ones', () => {
    const spaciousLive = makeVenue({ id: 'a-spacious', name: 'Zeta Taproom' });
    const tightLowRisk = makeVenue({
      id: 'b-tight',
      name: 'Alpha Cafe',
      eventConfidence: 'low_event_venue',
      eventFeed: { type: 'none' },
      mtgProfile: {
        ...makeVenue().mtgProfile,
        tableSize: 'tight',
      },
    });
    const query = { date: '2026-12-17', start: '18:00', end: '22:00' };
    const ranked = rankEvaluations([
      evaluateVenueAvailability(tightLowRisk, [], undefined, query),
      evaluateVenueAvailability(spaciousLive, [], { status: 'ok', eventCount: 1 }, query),
    ]);
    expect(ranked[0].venue.id).toBe('a-spacious');
  });
});

describe('URL filter state serialization', () => {
  it('round-trips date, time window, category, tags, and search query', () => {
    const input = {
      mode: 'night' as const,
      venueId: '',
      pref: 'any' as const,
      date: '2026-12-18',
      start: '19:00',
      end: '23:00',
      city: 'Fort Collins',
      neighborhood: 'Midtown',
      savedOnly: false,
      category: 'brewery' as const,
      tags: ['spacious' as const, 'food' as const],
      search: 'mezzanine',
    };
    const qs = serializeFilterStateToSearch(input);
    const parsed = parseFilterStateFromSearch(qs, '2026-12-12');
    expect(parsed).toEqual(input);
  });

  it('round-trips By Venue mode URL state', () => {
    const qs = serializeFilterStateToSearch({
      mode: 'venue',
      venueId: 'avogadros-number',
      pref: 'evening',
      date: '2026-12-12',
      start: '18:00',
      end: '22:00',
      city: 'all',
      neighborhood: 'all',
      savedOnly: false,
      category: 'all',
      tags: [],
      search: '',
    });
    expect(qs).toBe('?mode=venue&venue=avogadros-number&pref=evening');
    const parsed = parseFilterStateFromSearch(qs, '2026-12-12');
    expect(parsed.mode).toBe('venue');
    expect(parsed.venueId).toBe('avogadros-number');
    expect(parsed.pref).toBe('evening');
  });
});
