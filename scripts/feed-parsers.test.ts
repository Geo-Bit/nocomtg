import { describe, expect, it } from 'vitest';
import {
  cleanText,
  parseIcsEvents,
  parseSquarespaceJson,
  parseTribeEventsJson,
} from './feed-parsers';

const SAMPLE_ICS = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//NoCoMTG//Test//EN
BEGIN:VEVENT
UID:evt-1@test
DTSTART:20261218T010000Z
DTEND:20261218T030000Z
SUMMARY:Geeks Who Drink Trivia
DESCRIPTION:Weekly <b>trivia</b> &amp; prizes!
CATEGORIES:Trivia
END:VEVENT
BEGIN:VEVENT
UID:evt-2@test
DTSTART:20261217T230000Z
DTEND:20261218T030000Z
SUMMARY:La Piadina
CATEGORIES:Food Trucks
END:VEVENT
BEGIN:VEVENT
UID:evt-3@test
DTSTART:20261219T010000Z
DTEND:20261219T040000Z
RRULE:FREQ=WEEKLY;COUNT=2
SUMMARY:Friday Night Magic - Commander
END:VEVENT
END:VCALENDAR`;

describe('feed-parsers', () => {
  it('strips HTML and decodes entities cleanly', () => {
    expect(cleanText('Weekly <b>trivia</b> &amp; &quot;prizes&quot;')).toBe(
      'Weekly trivia & "prizes"'
    );
  });

  it('parses ICS events into Mountain Time (America/Denver) and expands RRULEs', () => {
    const start = new Date('2026-12-12T00:00:00Z');
    const end = new Date('2026-12-31T23:59:59Z');
    const events = parseIcsEvents(SAMPLE_ICS, 'sample-venue', start, end);

    // 2026-12-18 01:00Z = 2026-12-17 18:00 MST (UTC-7)
    const trivia = events.find((e) => e.title.includes('Trivia'));
    expect(trivia).toBeDefined();
    expect(trivia?.date).toBe('2026-12-17');
    expect(trivia?.start).toBe('18:00');
    expect(trivia?.end).toBe('20:00');
    expect(trivia?.impact).toBe('conflict');

    // Food truck category -> info (non-blocking perk!)
    const truck = events.find((e) => e.title === 'La Piadina');
    expect(truck?.date).toBe('2026-12-17');
    expect(truck?.start).toBe('16:00');
    expect(truck?.end).toBe('20:00');
    expect(truck?.impact).toBe('info');

    // RRULE COUNT=2 -> 2 Friday Night Magic occurrences (Dec 18 & Dec 25 in MST)
    const fnms = events.filter((e) => e.title.includes('Friday Night Magic'));
    expect(fnms).toHaveLength(2);
    expect(fnms.map((e) => e.date)).toEqual(['2026-12-18', '2026-12-25']);
    expect(fnms[0].impact).toBe('mtg_event');
  });

  it('preserves local wall-clock time for TZID=America/Denver recurring events', () => {
    const denverIcs = `BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:tzid-rrule@test
DTSTART;TZID=America/Denver:20261212T180000
DTEND;TZID=America/Denver:20261212T220000
RRULE:FREQ=WEEKLY;COUNT=2;BYDAY=SA
SUMMARY:MTG Casual Commander
DESCRIPTION:No prerelease required, just casual pods.
END:VEVENT
END:VCALENDAR`;
    const events = parseIcsEvents(
      denverIcs,
      'haunted-game-cafe',
      new Date('2026-12-11T00:00:00Z'),
      new Date('2026-12-25T00:00:00Z')
    );
    expect(events).toHaveLength(2);
    expect(events[0].date).toBe('2026-12-12');
    expect(events[0].start).toBe('18:00');
    expect(events[0].end).toBe('22:00');
    expect(events[0].impact).toBe('mtg_event');
  });

  it('parses WordPress Tribe Events JSON payloads', () => {
    const events = parseTribeEventsJson(
      {
        events: [
          {
            title: 'Bluegrass Live Music',
            start_date: '2026-12-18 19:00:00-07:00',
            end_date: '2026-12-18 21:00:00-07:00',
            categories: [{ name: 'Live Music' }],
          },
        ],
      },
      'tribe-venue',
      '2026-12-12',
      '2026-12-31'
    );
    expect(events).toHaveLength(1);
    expect(events[0].date).toBe('2026-12-18');
    expect(events[0].impact).toBe('conflict');
  });

  it('parses Squarespace JSON payloads', () => {
    const events = parseSquarespaceJson(
      {
        upcoming: [
          {
            title: 'Tuesday Trivia Night',
            startDate: Date.parse('2026-12-16T02:00:00Z'), // Dec 15 19:00 MST
            endDate: Date.parse('2026-12-16T04:00:00Z'),
            fullUrl: '/events/trivia',
          },
        ],
      },
      'sq-venue',
      'https://example.com',
      '2026-12-12',
      '2026-12-31'
    );
    expect(events).toHaveLength(1);
    expect(events[0].date).toBe('2026-12-15');
    expect(events[0].start).toBe('19:00');
    expect(events[0].url).toBe('https://example.com/events/trivia');
    expect(events[0].impact).toBe('conflict');
  });
});
