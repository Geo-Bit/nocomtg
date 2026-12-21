import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App, type AppData } from './App';
import { VenueSchema } from './lib/schema';

const MOCK_DATA: AppData = {
  venues: [
    {
      id: 'haunted-game-cafe',
      name: 'The Haunted Game Cafe',
      city: 'Fort Collins',
      neighborhood: 'Midtown',
      category: 'lgs',
      address: '3307 S College Ave #107',
      mapsUrl: 'https://maps.google.com/?q=haunted',
      website: 'https://www.hauntedgamecafe.com/',
      calendarUrl: 'https://www.hauntedgamecafe.com/pages/calendar-and-event-info',
      menuUrl: 'https://www.hauntedgamecafe.com/pages/cafe-menu',
      hours: {
        mon: { open: '11:00', close: '19:00' },
        tue: { open: '11:00', close: '19:00' },
        wed: { open: '10:00', close: '22:00' },
        thu: { open: '10:00', close: '22:00' },
        fri: { open: '10:00', close: '22:00' },
        sat: { open: '10:00', close: '22:00' },
        sun: { open: '11:00', close: '19:00' },
      },
      mtgProfile: {
        tableSize: 'spacious',
        lighting: 'bright',
        noise: 'moderate',
        allAges: true,
        food: 'snacks',
        drinks: 'coffee_tea',
        cost: 'table_fee',
        commanderNotes: 'Huge gaming tables.',
      },
      reservations: {
        available: true,
        url: 'https://www.hauntedgamecafe.com/pages/table-reservations',
        label: 'Tables ($12/3h · $14/4h)',
        note: '8 themed tables seating 6–7.',
      },
      eventConfidence: 'live_feed',
      recurringEvents: [],
      eventFeed: { type: 'ics', url: 'https://example.com/hgc.ics' },
      lastVerified: '2026-12-12',
    },
    {
      id: 'gilded-goat-midtown',
      name: 'Gilded Goat Brewing — Midtown',
      city: 'Fort Collins',
      neighborhood: 'Midtown',
      category: 'brewery',
      address: '3500 S College Ave #194',
      mapsUrl: 'https://maps.google.com/?q=gilded',
      website: 'https://www.gildedgoatbrewing.com/',
      calendarUrl: 'https://www.gildedgoatbrewing.com/calendars',
      hours: {
        mon: { open: '13:00', close: '21:00' },
        tue: { open: '13:00', close: '21:00' },
        wed: { open: '13:00', close: '21:00' },
        thu: { open: '13:00', close: '21:00' },
        fri: { open: '12:00', close: '21:00' },
        sat: { open: '12:00', close: '21:00' },
        sun: { open: '12:00', close: '19:00' },
      },
      mtgProfile: {
        tableSize: 'spacious',
        lighting: 'bright',
        noise: 'moderate',
        allAges: true,
        food: 'byo_food',
        drinks: 'beer_craft',
        cost: 'purchase_expected',
        commanderNotes: 'Upstairs mezzanine tables.',
      },
      eventConfidence: 'check_calendar',
      recurringEvents: [
        {
          title: 'Trivia Night',
          day: 'tue',
          start: '19:00',
          end: '21:00',
          impact: 'conflict',
        },
      ],
      eventFeed: { type: 'none' },
      lastVerified: '2026-12-12',
    },
  ],
  events: [
    {
      venueId: 'gilded-goat-midtown',
      title: 'La Piadina',
      date: '2026-12-17',
      start: '16:00',
      end: '20:00',
      allDay: false,
      impact: 'food_truck',
      source: 'feed',
    },
  ],
  meta: {
    syncedAt: '2026-12-12T20:00:00.000Z',
    windowStart: '2026-12-11',
    windowEnd: '2027-02-10',
    feeds: {
      'haunted-game-cafe': { status: 'ok', eventCount: 5 },
      'gilded-goat-midtown': { status: 'none', eventCount: 0 },
    },
  },
};

describe('App UI', () => {
  it('lists Road34 under Check Calendar with its late hours and Commander details', () => {
    const snapshot: AppData['venues'] = JSON.parse(
      readFileSync(resolve('public/data/venues.json'), 'utf8')
    );
    const venue = VenueSchema.parse(snapshot.find(({ id }) => id === 'road34'));
    render(
      <App
        initialData={{ venues: [venue], events: [], meta: null }}
        initialSearch="?date=2026-12-17&start=21:00&end=01:00"
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Breweries' }));
    const section = within(screen.getByRole('region', { name: 'Check Calendar' }));
    expect(section.getByRole('heading', { name: 'Road34' })).toBeInTheDocument();
    expect(section.getByText('Open till 2:00 AM')).toBeInTheDocument();
    expect(section.getByRole('link', { name: 'Menu' })).toHaveAttribute(
      'href',
      'https://www.road34.com/what-to-eat-and-drink.html'
    );

    fireEvent.click(section.getByRole('button', { name: 'Details' }));
    expect(section.getByText(/large tables.*attached bike shop/i)).toBeInTheDocument();
    expect(section.getByRole('link', { name: /Website/ })).toHaveAttribute(
      'href',
      'https://www.road34.com/'
    );
  });

  it('groups venues into Clear and Check Calendar / Conflict for a selected night', () => {
    // 2026-12-17 is Thursday: HGC open till 22:00 (live ok -> Clear), Gilded Goat closes at 21:00 (1h early -> Check)
    render(<App initialData={MOCK_DATA} initialSearch="?date=2026-12-17&start=18:00&end=22:00" />);

    expect(screen.getByRole('heading', { name: 'Clear to Play' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Check Calendar' })).toBeInTheDocument();
    expect(screen.getByText('The Haunted Game Cafe')).toBeInTheDocument();
    expect(screen.getByText('Gilded Goat Brewing — Midtown')).toBeInTheDocument();
    expect(screen.getByText('Reservable')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Reserve/i })).toHaveAttribute(
      'href',
      'https://www.hauntedgamecafe.com/pages/table-reservations'
    );
    expect(screen.getByRole('link', { name: /Menu/i })).toHaveAttribute(
      'href',
      'https://www.hauntedgamecafe.com/pages/cafe-menu'
    );
    expect(screen.getByRole('link', { name: /La Piadina/i })).toHaveAttribute(
      'href',
      'https://www.lapiadinafoco.com/'
    );
  });

  it('auto-compacts Conflict or Closed by default and expands on click, filters by category, and expands details', () => {
    render(<App initialData={MOCK_DATA} initialSearch="?date=2026-12-15&start=18:00&end=21:00" />);

    // On Tuesday 2026-12-15, Gilded Goat has Trivia Night -> Conflict, auto-collapsed by default!
    expect(screen.getByRole('heading', { name: 'Conflict or Closed' })).toBeInTheDocument();
    expect(screen.queryByText('Trivia Night')).not.toBeInTheDocument();

    // Expanding Conflict or Closed reveals the Trivia Night conflict card
    fireEvent.click(screen.getByRole('button', { name: /Conflict or Closed/i }));
    expect(screen.getByText('Trivia Night')).toBeInTheDocument();

    // Filter to Breweries only
    fireEvent.click(screen.getByRole('button', { name: 'Breweries' }));
    expect(screen.queryByText('The Haunted Game Cafe')).not.toBeInTheDocument();
    expect(screen.getByText('Gilded Goat Brewing — Midtown')).toBeInTheDocument();

    // Expand details drawer
    fireEvent.click(screen.getByRole('button', { name: /Details/i }));
    expect(screen.getByText(/Upstairs mezzanine tables/i)).toBeInTheDocument();
  });

  it('supports By Venue pathway to inspect recommended days for a chosen spot', () => {
    render(<App initialData={MOCK_DATA} initialSearch="?date=2026-12-17&start=18:00&end=22:00" />);

    // Jump straight from a venue card via "Best nights ->"
    const bestNightBtns = screen.getAllByRole('button', { name: /Best nights/i });
    fireEvent.click(bestNightBtns[0]);

    expect(screen.getByRole('heading', { name: /Recommended Windows/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'The Haunted Game Cafe' })).toBeInTheDocument();

    // Switch venue via selector dropdown to Gilded Goat
    fireEvent.change(screen.getByLabelText('Choose a venue'), {
      target: { value: 'gilded-goat-midtown' },
    });
    expect(screen.getByRole('heading', { name: 'Gilded Goat Brewing — Midtown' })).toBeInTheDocument();
  });
});
