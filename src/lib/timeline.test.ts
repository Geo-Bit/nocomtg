import { describe, expect, it } from 'vitest';
import { evaluateVenueAvailability } from './availability';
import type { SyncedEvent, Venue } from './schema';
import { buildPodPitch, buildVenueTimeline, computeTimelineRange } from './timeline';
import { computeWeekPulse } from './weekPulse';

const SAMPLE_VENUE: Venue = {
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
    commanderNotes: 'Open till 10 PM daily.',
  },
  eventConfidence: 'live_feed',
  recurringEvents: [],
  eventFeed: { type: 'json_ld', url: 'https://www.tectonicbrewing.com/events/' },
  lastVerified: '2026-12-12',
};

describe('timeline & pod pitch helpers', () => {
  it('computes a sensible whole-hour timeline scale around 6-10 PM', () => {
    const range = computeTimelineRange('18:00', '22:00');
    expect(range.startMin).toBe(1020); // 5:00 PM
    expect(range.endMin).toBe(1380); // 11:00 PM
    expect(range.ticks.length).toBeGreaterThanOrEqual(3);
  });

  it('plots open hours, requested play bracket, and conflicting events proportionally', () => {
    const model = buildVenueTimeline(
      { open: '15:00', close: '22:00' },
      [
        {
          title: 'Tectonic Trivia',
          start: '19:00',
          end: '21:00',
          allDay: false,
          impact: 'conflict',
          source: 'feed',
        },
      ],
      '18:00',
      '22:00'
    );

    expect(model.openSegment).not.toBeNull();
    expect(model.eventSegments).toHaveLength(1);
    expect(model.eventSegments[0].kind).toBe('conflict');
    expect(model.eventSegments[0].leftPct).toBeGreaterThan(25);
    expect(model.eventSegments[0].leftPct).toBeLessThan(40);
  });

  it('generates a crisp copy-ready pod pitch with food truck and shareable URL', () => {
    const events: SyncedEvent[] = [
      {
        venueId: 'tectonic-brewing',
        title: 'La Piadina',
        date: '2026-12-17',
        start: '16:00',
        end: '20:00',
        allDay: false,
        impact: 'food_truck',
        source: 'feed',
      },
    ];
    const evaluation = evaluateVenueAvailability(
      SAMPLE_VENUE,
      events,
      { status: 'ok', eventCount: 1 },
      { date: '2026-12-17', start: '18:00', end: '22:00' }
    );
    const pitch = buildPodPitch(evaluation, '2026-12-17', '18:00', '22:00');
    expect(pitch).toContain('Tectonic Brewing Company');
    expect(pitch).toContain('food truck: La Piadina');
    expect(pitch).toContain('https://nocomtg.com/?mode=venue&venue=tectonic-brewing');
  });

  it('computes 7-day pulse counts accurately', () => {
    const events: SyncedEvent[] = [
      {
        venueId: 'tectonic-brewing',
        title: 'Tectonic Bingo Night',
        date: '2026-12-15',
        start: '18:00',
        end: '21:00',
        allDay: false,
        impact: 'conflict',
        source: 'feed',
      },
    ];
    const pulse = computeWeekPulse(
      [SAMPLE_VENUE],
      events,
      { 'tectonic-brewing': { status: 'ok', eventCount: 1 } },
      '2026-12-14',
      '18:00',
      '22:00',
      4
    );
    expect(pulse).toHaveLength(4);
    expect(pulse[0].clearCount).toBe(1); // Mon Dec 14 clear
    expect(pulse[1].clearCount).toBe(0); // Tue Dec 15 bingo conflict
    expect(pulse[2].clearCount).toBe(1); // Wed Dec 16 clear
  });
});
