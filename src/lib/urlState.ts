import type { VenueCategory } from './schema';

export type FilterTag =
  | 'spacious'
  | 'food'
  | 'drinks_alcohol'
  | 'all_ages'
  | 'quiet_bright'
  | 'free'
  | 'local_favorite';

export interface AppFilterState {
  date: string;
  start: string;
  end: string;
  city: string; // 'all' or city name
  category: 'all' | VenueCategory;
  tags: FilterTag[];
  search: string;
}

const VALID_CATEGORIES = new Set(['all', 'lgs', 'brewery', 'cafe_bar']);
const VALID_TAGS = new Set<FilterTag>([
  'spacious',
  'food',
  'drinks_alcohol',
  'all_ages',
  'quiet_bright',
  'free',
  'local_favorite',
]);

export function formatLocalDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseDateStr: string, days: number): string {
  const [y, m, d] = baseDateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function getNextWeekdayISO(baseDateStr: string, targetDow: number): string {
  // targetDow: 0=Sun..6=Sat
  const [y, m, d] = baseDateStr.split('-').map(Number);
  const currentDow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const diff = (targetDow - currentDow + 7) % 7;
  return addDaysISO(baseDateStr, diff);
}

export function getDefaultFilterState(todayStr = formatLocalDateISO(new Date())): AppFilterState {
  return {
    date: todayStr,
    start: '18:00',
    end: '22:00',
    city: 'all',
    category: 'all',
    tags: [],
    search: '',
  };
}

export function parseFilterStateFromSearch(
  searchStr: string,
  todayStr = formatLocalDateISO(new Date())
): AppFilterState {
  const defaults = getDefaultFilterState(todayStr);
  const params = new URLSearchParams(searchStr);

  const date = params.get('date');
  const start = params.get('start');
  const end = params.get('end');
  const city = params.get('city');
  const category = params.get('cat');
  const tagsRaw = params.get('tags');
  const q = params.get('q');

  const timeRe = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;

  return {
    date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : defaults.date,
    start: start && timeRe.test(start) ? start : defaults.start,
    end: end && timeRe.test(end) ? end : defaults.end,
    city: city && city.trim() ? city.trim() : defaults.city,
    category:
      category && VALID_CATEGORIES.has(category)
        ? (category as AppFilterState['category'])
        : defaults.category,
    tags: tagsRaw
      ? tagsRaw
          .split(',')
          .map((t) => t.trim() as FilterTag)
          .filter((t) => VALID_TAGS.has(t))
      : [],
    search: q ?? '',
  };
}

export function serializeFilterStateToSearch(state: AppFilterState): string {
  const params = new URLSearchParams();
  params.set('date', state.date);
  params.set('start', state.start);
  params.set('end', state.end);
  if (state.city !== 'all') params.set('city', state.city);
  if (state.category !== 'all') params.set('cat', state.category);
  if (state.tags.length > 0) params.set('tags', state.tags.join(','));
  if (state.search.trim()) params.set('q', state.search.trim());
  return `?${params.toString()}`;
}
