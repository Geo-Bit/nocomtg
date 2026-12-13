import { describe, expect, it } from 'vitest';
import type { SyncedEvent, Venue } from './schema';
import {
  planVenueUpcomingDays,
  subtractBlockingIntervals,
  summarizeVenueWeeklyPattern,
} from './venuePlanner';

function makeSampleVenue(overrides: Partial<Venue> = {}): Venue {
  return {
    id: 'tectonic-brewing',
    name: 'Tectonic Brewing Company',
    city: 'Fort Collins',
    neighborhood: 'Midtown East',
    category: 'brewery',
    address: '1624 S Lemay Ave',
    mapsUrl: 'https://maps.google.com/?q=tectonic',
    website: 'https://www.tectonicbrewing.com/',
    calendarUrl: 'https://www.tectonicbrewing.com/events/',
    hours: {
      mon: { open: '15:00', close: '22:00' },
      tue: { open: '15:00', close: '22:00' },
      wed: { open: '15:00', close: '22:00' },
      thu: { open: '15:00', close: '22:00' },
      fri: { open: '12:00', close: '22:00' },
      sat: { open: '12:00', close: '22:00' },
      sun: { open: '12:00', close: '22:00' },
    },
    mtgProfile: {
      tableSize: 'spacious',
      lighting: 'bright',
      noise: 'moderate',
      allAges: true,
      food: 'food_trucks',
      drinks: 'beer_craft',
      cost: 'purchase_expected',
      commanderNotes: 'Open until 10 PM every night.',
    },
    eventConfidence: 'live_feed',
    recurringEvents: [],
    eventFeed: { type: 'json_ld', url: 'https://www.tectonicbrewing.com/events/' },
    lastVerified: '2026-12-12',
    ...overrides,
  };
}

describe('subtractBlockingIntervals', () => {
  it('splits an open day around a conflicting evening event', () => {
    // Open 12:00 (720) to 22:00 (1320), Trivia 19:00 (1140) to 21:00 (1260)
    expect(subtractBlockingIntervals(720, 1320, [[1140, 1260]])).toEqual([
      [720, 1140],
      [1260, 1320],
    ]);
  });
});

describe('planVenueUpcomingDays', () => {
  it('recommends great 6-10 PM nights and marks conflict nights as avoid for evening preference', () => {
    const venue = makeSampleVenue();
    const events: SyncedEvent[] = [
      {
        venueId: 'tectonic-brewing',
        title: 'Tectonic Bingo Night',
        date: '2026-12-15', // Tue
        start: '18:00',
        end: '21:00',
        allDay: false,
        impact: 'conflict',
        source: 'feed',
      },
      {
        venueId: 'tectonic-brewing',
        title: 'Tectonic Trivia',
        date: '2026-12-16', // Wed
        start: '19:00',
        end: '21:00',
        allDay: false,
        impact: 'conflict',
        source: 'feed',
      },
      {
        venueId: 'tectonic-brewing',
        title: 'La Piadina',
        date: '2026-12-17', // Thu
        start: '16:00',
        end: '20:00',
        allDay: false,
        impact: 'food_truck',
        source: 'feed',
      },
    ];

    const plan = planVenueUpcomingDays(
      venue,
      events,
      { status: 'ok', eventCount: 3 },
      '2026-12-14', // Mon
      7,
      'evening'
    );

    const mon = plan.find((d) => d.date === '2026-12-14')!;
    const tue = plan.find((d) => d.date === '2026-12-15')!;
    const wed = plan.find((d) => d.date === '2026-12-16')!;
    const thu = plan.find((d) => d.date === '2026-12-17')!;

    expect(mon.tier).toBe('great');
    expect(mon.recommendedSlot).toMatchObject({ start: '18:00', end: '22:00', kind: 'evening' });

    // Tue Bingo (6-9 PM) blocks evening completely
    expect(tue.tier).toBe('avoid');
    expect(tue.summary).toContain('Tectonic Bingo Night');

    // Wed Trivia (7-9 PM) leaves only 5-7 PM (<2.5h evening) -> avoid for Commander
    expect(wed.tier).toBe('avoid');
    expect(wed.summary).toContain('Tectonic Trivia');

    // Thu is clear + surfaces La Piadina food truck
    expect(thu.tier).toBe('great');
    expect(thu.foodTrucks).toHaveLength(1);
    expect(thu.foodTrucks[0].title).toBe('La Piadina');

    const weekly = summarizeVenueWeeklyPattern(plan);
    expect(weekly.bestDays).toContain('mon');
    expect(weekly.bestDays).toContain('thu');
    expect(weekly.avoidDays).toContain('tue');
  });

  it('recommends afternoon windows for early-closing venues like Gryphon Games', () => {
    const gryphon = makeSampleVenue({
      id: 'gryphon-games',
      name: 'Gryphon Games & Comics',
      hours: {
        mon: { open: '11:00', close: '18:00' },
        tue: { open: '11:00', close: '18:00' },
        wed: { open: '11:00', close: '18:00' },
        thu: { open: '11:00', close: '18:00' },
        fri: { open: '11:00', close: '18:00' },
        sat: { open: '11:00', close: '18:00' },
        sun: { open: '11:00', close: '16:00' },
      },
      eventFeed: { type: 'none' },
      eventConfidence: 'check_calendar',
    });

    const plan = planVenueUpcomingDays(gryphon, [], undefined, '2026-12-12', 2, 'any');
    expect(plan[0].tier).toBe('great');
    expect(plan[0].recommendedSlot).toMatchObject({
      start: '12:00',
      end: '16:00',
      kind: 'afternoon',
    });
  });

  it('does not recommend workday afternoon slots when a weekday evening has a conflict', () => {
    const venue = makeSampleVenue();
    const events: SyncedEvent[] = [
      {
        venueId: 'tectonic-brewing',
        title: 'Tectonic Bingo Night',
        date: '2026-12-15', // Tuesday
        start: '18:00',
        end: '21:00',
        allDay: false,
        impact: 'conflict',
        source: 'feed',
      },
    ];
    const plan = planVenueUpcomingDays(
      venue,
      events,
      { status: 'ok', eventCount: 1 },
      '2026-12-15',
      1,
      'any'
    );
    expect(plan[0].tier).toBe('avoid');
    expect(plan[0].summary).toContain('Tectonic Bingo Night');
  });

  it('does not recommend workday afternoon slots when a weekday evening has a 7-10 PM show conflict', () => {
    const venue = makeSampleVenue();
    const events: SyncedEvent[] = [
      {
        venueId: 'tectonic-brewing',
        title: 'Open Mic',
        date: '2026-12-15', // Tuesday
        start: '19:00',
        end: '22:00',
        allDay: false,
        impact: 'conflict',
        source: 'feed',
      },
    ];
    const plan = planVenueUpcomingDays(
      venue,
      events,
      { status: 'ok', eventCount: 1 },
      '2026-12-15',
      1,
      'any'
    );
    // 7-10 PM show leaves <2.5h after 5 PM -> marked avoid (never suggests 12-4 PM workday lunch!)
    expect(plan[0].tier).toBe('avoid');
    expect(plan[0].summary).toContain('Open Mic');
  });

  it('marks all-day holiday closures as avoid', () => {
    const venue = makeSampleVenue();
    const events: SyncedEvent[] = [
      {
        venueId: 'tectonic-brewing',
        title: 'Closed for Christmas',
        date: '2026-12-25',
        start: '00:00',
        end: '24:00',
        allDay: true,
        impact: 'conflict',
        source: 'feed',
      },
    ];
    const plan = planVenueUpcomingDays(venue, events, { status: 'ok', eventCount: 1 }, '2026-12-25', 1, 'any');
    expect(plan[0].tier).toBe('avoid');
    expect(plan[0].summary).toBe('Closed for Christmas');
  });
});
