import { Search, X } from 'lucide-react';
import type { VenueCategory } from '../lib/schema';
import type { AppFilterState, FilterTag } from '../lib/urlState';

interface FilterBarProps {
  state: AppFilterState;
  onChange: (patch: Partial<AppFilterState>) => void;
}

const CATEGORIES: Array<{ value: 'all' | VenueCategory; label: string }> = [
  { value: 'all', label: 'All Spots' },
  { value: 'brewery', label: 'Breweries' },
  { value: 'lgs', label: 'Game Stores' },
  { value: 'cafe_bar', label: 'Cafes & Bars' },
];

const TAG_OPTIONS: Array<{ value: FilterTag; label: string }> = [
  { value: 'spacious', label: 'Spacious Tables (4–5 mats)' },
  { value: 'food', label: 'Food Available' },
  { value: 'drinks_alcohol', label: 'Craft Beer / Bar' },
  { value: 'all_ages', label: 'All Ages' },
  { value: 'quiet_bright', label: 'Bright & Chill' },
  { value: 'free', label: 'Free to Play' },
];

export function FilterBar({ state, onChange }: FilterBarProps) {
  function toggleTag(tag: FilterTag) {
    const next = state.tags.includes(tag)
      ? state.tags.filter((t) => t !== tag)
      : [...state.tags, tag];
    onChange({ tags: next });
  }

  const hasActiveFilters =
    state.category !== 'all' || state.tags.length > 0 || state.search.trim().length > 0;

  return (
    <section aria-label="Filter venues" className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Category pills */}
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Venue category">
          {CATEGORIES.map((cat) => {
            const active = state.category === cat.value;
            return (
              <button
                key={cat.value}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ category: cat.value })}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-slate-100 text-slate-950 shadow-sm'
                    : 'border border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Search input */}
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            aria-label="Search venues"
            placeholder="Search name, area, notes…"
            value={state.search}
            onChange={(e) => onChange({ search: e.target.value })}
            className="w-full rounded-xl border border-slate-800 bg-slate-900/80 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 outline-none transition focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Commander-friendly tag toggles */}
      <div className="flex flex-wrap items-center gap-1.5">
        {TAG_OPTIONS.map((tag) => {
          const active = state.tags.includes(tag.value);
          return (
            <button
              key={tag.value}
              type="button"
              aria-pressed={active}
              onClick={() => toggleTag(tag.value)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                active
                  ? 'border border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border border-slate-800 bg-slate-900/50 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              {tag.label}
            </button>
          );
        })}

        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => onChange({ category: 'all', tags: [], search: '' })}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-slate-400 transition hover:text-rose-300"
          >
            <X className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>
    </section>
  );
}
