import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import type { VenueCategory } from '../lib/schema';
import type { AppFilterState, FilterTag } from '../lib/urlState';

interface FilterBarProps {
  state: AppFilterState;
  cities: string[];
  onChange: (patch: Partial<AppFilterState>) => void;
}

const CATEGORIES: Array<{ value: 'all' | VenueCategory; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'brewery', label: 'Breweries' },
  { value: 'lgs', label: 'Game Stores' },
  { value: 'cafe_bar', label: 'Cafes & Bars' },
];

const TAG_OPTIONS: Array<{ value: FilterTag; label: string }> = [
  { value: 'local_favorite', label: 'Local Favorites' },
  { value: 'reservable', label: 'Reservable Tables / Room' },
  { value: 'spacious', label: 'Big Tables (4–5 mats)' },
  { value: 'food', label: 'Food / Trucks' },
  { value: 'drinks_alcohol', label: 'Craft Beer / Bar' },
  { value: 'all_ages', label: 'All Ages' },
  { value: 'quiet_bright', label: 'Bright & Chill' },
  { value: 'free', label: 'Free to Play' },
];

export function FilterBar({ state, cities, onChange }: FilterBarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  function toggleTag(tag: FilterTag) {
    const next = state.tags.includes(tag)
      ? state.tags.filter((t) => t !== tag)
      : [...state.tags, tag];
    onChange({ tags: next });
  }

  const extraFilterCount = state.tags.length + (state.city !== 'all' ? 1 : 0);
  const hasAnyFilter =
    state.category !== 'all' || extraFilterCount > 0 || state.search.trim().length > 0;

  return (
    <section aria-label="Filter venues" className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Clean category tabs */}
        <div
          className="inline-flex rounded-xl border border-stone-200/90 bg-white p-1 shadow-2xs"
          role="group"
          aria-label="Venue category"
        >
          {CATEGORIES.map((cat) => {
            const active = state.category === cat.value;
            return (
              <button
                key={cat.value}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ category: cat.value })}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-stone-900 text-white shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Search + collapsible Filters drawer trigger */}
        <div className="flex flex-1 items-center justify-end gap-2 sm:flex-initial">
          <div className="relative flex-1 sm:w-52 sm:flex-initial">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
            <input
              type="search"
              aria-label="Search venues"
              placeholder="Search spots…"
              value={state.search}
              onChange={(e) => onChange({ search: e.target.value })}
              className="w-full rounded-xl border border-stone-200 bg-white py-1.5 pl-8 pr-3 text-xs text-stone-800 placeholder-stone-400 outline-none transition focus:border-emerald-700"
            />
          </div>

          <button
            type="button"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              drawerOpen || extraFilterCount > 0
                ? 'border-emerald-700/40 bg-emerald-50 text-emerald-900'
                : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300 hover:text-stone-900'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters
            {extraFilterCount > 0 && (
              <span className="rounded-full bg-emerald-800 px-1.5 py-0.2 text-[10px] font-semibold text-white">
                {extraFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Active filter summary pills when drawer is collapsed */}
      {!drawerOpen && state.tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {state.tags.map((tag) => {
            const label = TAG_OPTIONS.find((o) => o.value === tag)?.label ?? tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-700/25 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-900 transition hover:bg-emerald-100"
              >
                {label}
                <X className="h-3 w-3 opacity-60" />
              </button>
            );
          })}
          {hasAnyFilter && (
            <button
              type="button"
              onClick={() => onChange({ category: 'all', tags: [], search: '', city: 'all' })}
              className="px-2 py-0.5 text-xs text-stone-500 hover:text-stone-900"
            >
              Clear all
            </button>
          )}
        </div>
      )}

      {/* Expandable Commander preference drawer */}
      {drawerOpen && (
        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <span className="text-xs font-medium text-stone-500">Commander preferences</span>
            {hasAnyFilter && (
              <button
                type="button"
                onClick={() => onChange({ category: 'all', tags: [], search: '', city: 'all' })}
                className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 hover:text-rose-700"
              >
                <X className="h-3 w-3" />
                Reset all
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TAG_OPTIONS.map((tag) => {
              const active = state.tags.includes(tag.value);
              return (
                <button
                  key={tag.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleTag(tag.value)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-emerald-800 text-white'
                      : 'bg-stone-100 text-stone-700 hover:bg-stone-200/80'
                  }`}
                >
                  {tag.label}
                </button>
              );
            })}
          </div>

          {cities.length > 1 && (
            <div className="mt-3 flex items-center gap-2 border-t border-stone-100 pt-2.5 text-xs">
              <span className="text-stone-500">City:</span>
              <select
                aria-label="City"
                value={state.city}
                onChange={(e) => onChange({ city: e.target.value })}
                className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-800 outline-none"
              >
                <option value="all">All Northern Colorado</option>
                {cities.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
