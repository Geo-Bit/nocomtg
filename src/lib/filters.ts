import type { Venue } from './schema';
import type { AppFilterState, FilterTag } from './urlState';

export function venueMatchesTag(venue: Venue, tag: FilterTag): boolean {
  const p = venue.mtgProfile;
  switch (tag) {
    case 'spacious':
      return p.tableSize === 'spacious';
    case 'food':
      return p.food === 'full_kitchen' || p.food === 'food_trucks' || p.food === 'snacks';
    case 'drinks_alcohol':
      return p.drinks === 'beer_craft' || p.drinks === 'full_bar';
    case 'all_ages':
      return p.allAges;
    case 'quiet_bright':
      return p.lighting === 'bright' && p.noise !== 'lively';
    case 'free':
      return p.cost === 'free';
    case 'local_favorite':
      return venue.community?.tier === 'local_favorite';
  }
}

export function filterVenues(
  venues: Venue[],
  state: AppFilterState,
  savedVenueIds: string[] = []
): Venue[] {
  const needle = state.search.trim().toLowerCase();
  const savedSet = new Set(savedVenueIds);

  return venues.filter((venue) => {
    if (state.city !== 'all' && venue.city !== state.city) return false;
    if (state.neighborhood !== 'all' && venue.neighborhood !== state.neighborhood) return false;
    if (state.savedOnly && !savedSet.has(venue.id)) return false;
    if (state.category !== 'all' && venue.category !== state.category) return false;
    if (!state.tags.every((tag) => venueMatchesTag(venue, tag))) return false;
    if (needle) {
      const hay = `${venue.name} ${venue.neighborhood} ${venue.city} ${venue.address} ${venue.mtgProfile.commanderNotes}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });
}
