import type { Venue } from './schema';

export const REPO_URL = 'https://github.com/Geo-Bit/nocomtg';

export function getSuggestVenueUrl(): string {
  return `${REPO_URL}/issues/new?template=suggest-venue.yml`;
}

export function getReportUpdateUrl(venue: Venue): string {
  const params = new URLSearchParams({
    template: 'report-update.yml',
    title: `Update venue: ${venue.name}`,
    venue_name: `${venue.name} (${venue.id})`,
  });
  return `${REPO_URL}/issues/new?${params.toString()}`;
}
