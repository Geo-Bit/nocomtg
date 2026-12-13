import { describe, expect, it } from 'vitest';
import {
  cleanText,
  parseEventbriteOrganizerHtml,
  parseHtmlFoodTrucks,
  parseIcsEvents,
  parseJsonLdEvents,
  parseMecRssFeed,
  parseNewBelgiumEvents,
  parseSpotHopperEvents,
  parseSquarespaceJson,
  parseStodgyEventsHtml,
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

    // Food truck category -> food_truck (non-blocking perk!)
    const truck = events.find((e) => e.title === 'La Piadina');
    expect(truck?.date).toBe('2026-12-17');
    expect(truck?.start).toBe('16:00');
    expect(truck?.end).toBe('20:00');
    expect(truck?.impact).toBe('food_truck');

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

  it('parses WordPress Tribe Events JSON with local Mountain Time strings safely', () => {
    const events = parseTribeEventsJson(
      {
        events: [
          {
            title: 'Whole Space Closed 5&#8211;9pm',
            start_date: '2026-12-18 17:00:00',
            end_date: '2026-12-18 21:00:00',
          },
        ],
      },
      'wolverine-farm',
      '2026-12-12',
      '2026-12-31'
    );
    expect(events).toHaveLength(1);
    expect(events[0].title).toBe('Whole Space Closed 5–9pm');
    expect(events[0].date).toBe('2026-12-18');
    expect(events[0].start).toBe('17:00');
    expect(events[0].end).toBe('21:00');
    expect(events[0].impact).toBe('conflict');
  });

  it('parses JSON-LD Event blocks into Mountain Time', () => {
    const html = `
      <html><head>
        <script type="application/ld+json">
          {"@type":"Event","name":"Tectonic Trivia","startDate":"2026-12-17T02:00:00.000Z","endDate":"2026-12-17T04:00:00.000Z","url":"/events/trivia"}
        </script>
      </head></html>
    `;
    const events = parseJsonLdEvents(
      html,
      'tectonic-brewing',
      'https://www.tectonicbrewing.com',
      '2026-12-12',
      '2026-12-31'
    );
    expect(events).toHaveLength(1);
    expect(events[0].date).toBe('2026-12-16'); // 02:00Z = Dec 16 19:00 MST
    expect(events[0].start).toBe('19:00');
    expect(events[0].end).toBe('21:00');
    expect(events[0].impact).toBe('conflict');
  });

  it('parses SpotHopper show blocks including closures and early closes', () => {
    const html = `
      <section><div class="item row"><div class="item-text">
        <h2>Open Mic</h2><h3>Tuesday December 15th</h3>
        <div data-event-id="123"></div>
        <p>Every Tuesday</p>
      </div></div></section>
      <section><div class="item row"><div class="item-text">
        <h2>Christmas Eve</h2><h3>Thursday December 24th</h3>
        <div data-event-id="124"></div>
        <p>Closing Early at 4pm</p>
      </div></div></section>
      <section><div class="item row"><div class="item-text">
        <h2>Christmas Day</h2><h3>Friday December 25th</h3>
        <div data-event-id="125"></div>
        <p>CLOSED</p>
      </div></div></section>
    `;
    const events = parseSpotHopperEvents(
      html,
      'avogadros-number',
      'https://avogadros.com/',
      '2026-12-12',
      '2027-01-15'
    );
    expect(events).toHaveLength(3);
    expect(events[0]).toMatchObject({
      date: '2026-12-15',
      title: 'Open Mic',
      start: '19:00',
      end: '22:00',
      impact: 'conflict',
    });
    expect(events[1]).toMatchObject({
      date: '2026-12-24',
      start: '16:00',
      end: '24:00',
      impact: 'conflict',
    });
    expect(events[2]).toMatchObject({
      date: '2026-12-25',
      allDay: true,
      impact: 'conflict',
    });
  });

  it('parses New Belgium carousels (events + food trucks) and Adjusted Hours closures', () => {
    const html = `
      <div><h3>ADJUSTED HOURS</h3>
        <p>December 24 &amp; 25: CLOSED</p>
        <p>December 31: Open 12-6pm</p>
      </accessibility-caption></div>
      <div data-component="EventsCarouselModule">
        <h2>Upcoming Events in Fort Collins</h2>
        <ul>
          <li class="glide__slide">
            <p class="date t4">Wednesday, December 16, 2026</p>
            <p class="s header-title">Trivia Hosted by New Belgium</p>
            <div class="slide__details"><p>Join 6:30-8pm.</p></div>
          </li>
        </ul>
      </div>
      <div data-component="EventsCarouselModule">
        <h2>UPCOMING FOOD TRUCKS</h2>
        <ul>
          <li class="glide__slide">
            <p class="date t4">Tuesday, December 15, 2026</p>
            <p class="s header-title">Scrooge Maki</p>
            <div class="slide__details"><p>Sushi &amp; Ramen</p></div>
          </li>
        </ul>
      </div>
    `;
    const events = parseNewBelgiumEvents(
      html,
      'new-belgium-brewing',
      'https://www.newbelgium.com/visit/fort-collins/',
      '2026-12-12',
      '2027-01-15'
    );
    expect(events.find((e) => e.title.includes('Trivia'))).toMatchObject({
      date: '2026-12-16',
      start: '18:30',
      end: '20:00',
      impact: 'conflict',
    });
    expect(events.find((e) => e.title === 'Scrooge Maki')).toMatchObject({
      date: '2026-12-15',
      impact: 'food_truck',
    });
    expect(events.filter((e) => e.allDay && e.impact === 'conflict')).toHaveLength(2);
    expect(events.find((e) => e.date === '2026-12-31')).toMatchObject({
      start: '18:00',
      end: '24:00',
      impact: 'conflict',
    });
  });

  it('parses Eventbrite organizer cards with Today/Tomorrow/Weekday/Explicit dates', () => {
    const html = `
      <section class="EventCardDetails__eventCardDetails">
        <a href="/e/trivia-night-123"><h3>Trivia Night @ Odell FoCo</h3></a>
        <p>Tomorrow • 6:00 PM and 9+ more</p>
      </section>
      <section class="EventCardDetails__eventCardDetails">
        <a href="/e/open-game-456"><h3>Open Game Nights at Odell Brewing Co.</h3></a>
        <p>Tuesday • 4:00 PM and 9+ more</p>
      </section>
      <section class="EventCardDetails__eventCardDetails">
        <a href="/e/yoga-789"><h3>Slow Flow Yoga</h3></a>
        <p>Sun, Dec 20 • 4:00 PM</p>
      </section>
    `;
    const events = parseEventbriteOrganizerHtml(
      html,
      'odell-brewing',
      '2026-12-13', // Sunday
      '2026-12-12',
      '2027-01-15'
    );
    expect(events).toHaveLength(3);
    expect(events[0]).toMatchObject({ date: '2026-12-14', start: '18:00', impact: 'conflict' });
    expect(events[1]).toMatchObject({ date: '2026-12-15', start: '16:00', impact: 'mtg_event' });
    expect(events[2]).toMatchObject({ date: '2026-12-20', start: '16:00', impact: 'conflict' });
  });

  it('parses Modern Events Calendar (MEC) RSS and filters by location', () => {
    const xml = `
      <rss><channel>
        <item>
          <title>Monday Night Poker</title>
          <link>https://verbotenbrewing.com/events/poker/</link>
          <mec:startDate>2026-12-14</mec:startDate>
          <mec:startHour>6:00 pm</mec:startHour>
          <mec:endHour>8:00 pm</mec:endHour>
          <mec:location>127 E. 5th St, Loveland, CO 80537</mec:location>
        </item>
        <item>
          <title>Forbidden Run Club Tuesdays</title>
          <link>https://verbotenbrewing.com/events/run-club/</link>
          <mec:startDate>2026-12-15</mec:startDate>
          <mec:startHour>5:30 pm</mec:startHour>
          <mec:endHour>5:30 pm</mec:endHour>
          <mec:location>1611 S College Ave Unit 1609, Fort Collins, CO 80525</mec:location>
        </item>
      </channel></rss>
    `;
    const events = parseMecRssFeed(xml, 'verboten-brewing-north', '2026-12-12', '2026-12-31', 'Fort Collins');
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      date: '2026-12-15',
      title: 'Forbidden Run Club Tuesdays',
      start: '17:30',
      end: '19:30',
      impact: 'conflict',
    });
  });

  it('parses Stodgy Brewing static HTML featured events', () => {
    const html = `
      <div>
        <h2>Featured Events</h2>
        <h3>Euchre Tournament</h3>
        <p>Wednesday, 12/16: 5:30 PM - 8:30 PM</p>
        <p>First and Third Wednesday of every month.</p>
      </div>
    `;
    const events = parseStodgyEventsHtml(
      html,
      'stodgy-brewing',
      'https://stodgybrewing.com/events/',
      '2026-12-12',
      '2027-01-15'
    );
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      date: '2026-12-16',
      title: 'Euchre Tournament',
      start: '17:30',
      end: '20:30',
      impact: 'conflict',
    });
  });

  it('parses HTML food truck schedule pages including Dec->Jan rollover', () => {
    const html = `
      <div>
        <h4>Saturday, December 12</h4><p>Schnitzel Wagon</p>
        <h4>Friday, January 1</h4><p>La Piadina</p>
      </div>
    `;
    const events = parseHtmlFoodTrucks(
      html,
      'zwei-brewing',
      'https://www.zweibrewing.com/food-truck.aspx',
      '2026-12-11',
      '2027-01-15'
    );
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      date: '2026-12-12',
      title: 'Schnitzel Wagon',
      impact: 'food_truck',
    });
    expect(events[1]).toMatchObject({
      date: '2027-01-01',
      title: 'La Piadina',
      impact: 'food_truck',
    });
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
