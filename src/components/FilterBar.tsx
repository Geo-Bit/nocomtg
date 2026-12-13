import { Bookmark, Search, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import type { VenueCategory } from '../lib/schema';
import type { AppFilterState, FilterTag } from '../lib/urlState';

interface FilterBarProps {
  state: AppFilterState;
  cities: string[];
  neighborhoods: string[];
  savedCount: number;
  onChange: (patch: Partial<AppFilterState>) => void;
}

const CATEGORIES: Array<{ value: 'all' | VenueCategory; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'brewery', label: 'Breweries' },
  { value: 'lgs', label: 'Game Stores' },
  { value: 'cafe_bar', label: 'Cafes & Pubs' },
];

const TAG_OPTIONS: Array<{ value: FilterTag; label: string }> = [
  { value: 'local_favorite', label: 'Local Favorites' },
  { value: 'spacious', label: 'Big Tables (4–5 mats)' },
  { value: 'food', label: 'Food / Trucks' },
  { value: 'drinks_alcohol', label: 'Craft Beer / Bar' },
  { value: 'all_ages', label: 'All Ages' },
  { value: 'quiet_bright', label: 'Bright & Chill' },
  { value: 'free', label: 'Free to Play' },
];

export function FilterBar({
  state,
  cities,
  neighborhoods,
  savedCount,
  onChange,
}: FilterBarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  function toggleTag(tag: FilterTag) {
    const next = state.tags.includes(tag)
      ? state.tags.filter((t) => t !== tag)
      : [...state.tags, tag];
    onChange({ tags: next });
  }

  const extraFilterCount =
    state.tags.length +
    (state.city !== 'all' ? 1 : 0) +
    (state.neighborhood !== 'all' ? 1 : 0);
  const hasAnyFilter =
    state.category !== 'all' ||
    state.savedOnly ||
    extraFilterCount > 0 ||
    state.search.trim().length > 0;

  return (
    <section aria-label="Filter venues" className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule)] pb-3">
        {/* Architectural underline category selector */}
        <div className="flex flex-wrap items-center gap-4" role="group" aria-label="Venue category">
          {CATEGORIES.map((cat) => {
            const active = state.category === cat.value && !state.savedOnly;
            return (
              <button
                key={cat.value}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ category: cat.value, savedOnly: false })}
                className={`border-b-2 pb-1 text-xs font-semibold transition ${
                  active
                    ? 'border-[var(--ink)] text-[var(--ink)]'
                    : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}

          {(savedCount > 0 || state.savedOnly) && (
            <button
              type="button"
              aria-pressed={state.savedOnly}
              onClick={() => onChange({ savedOnly: !state.savedOnly })}
              className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-xs font-medium transition ${
                state.savedOnly
                  ? 'bg-[var(--copper)] text-white'
                  : 'text-[var(--copper)] hover:bg-[var(--copper-soft)]'
              }`}
            >
              <Bookmark className="h-3 w-3 fill-current" />
              Saved ({savedCount})
            </button>
          )}
        </div>

        {/* Search + quiet Filters button */}
        <div className="flex flex-1 items-center justify-end gap-2 sm:flex-initial">
          <div className="relative flex-1 sm:w-48 sm:flex-initial">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="search"
              aria-label="Search venues"
              placeholder="Search spots…"
              value={state.search}
              onChange={(e) => onChange({ search: e.target.value })}
              className="w-full rounded-[4px] border border-[var(--rule-strong)] bg-[var(--sheet)] py-1.5 pl-8 pr-2.5 text-xs text-[var(--ink)] placeholder-[var(--ink-muted)] outline-none transition focus:border-[var(--pine)]"
            />
          </div>

          <button
            type="button"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1.5 text-xs font-medium transition ${
              drawerOpen || extraFilterCount > 0
                ? 'border-[var(--pine)] bg-[var(--pine-soft)] text-[var(--pine)]'
                : 'border-[var(--rule-strong)] bg-[var(--sheet)] text-[var(--ink-secondary)] hover:border-[var(--ink)] hover:text-[var(--ink)]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters
            {extraFilterCount > 0 && (
              <span className="font-mono-tabular text-[11px] font-semibold">
                ({extraFilterCount})
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Active filter chips when drawer closed */}
      {!drawerOpen && (state.tags.length > 0 || state.neighborhood !== 'all') && (
        <div className="flex flex-wrap items-center gap-1.5">
          {state.neighborhood !== 'all' && (
            <button
              type="button"
              onClick={() => onChange({ neighborhood: 'all' })}
              className="inline-flex items-center gap-1 rounded-[3px] border border-[var(--pine-border)] bg-[var(--pine-soft)] px-2 py-0.5 text-xs font-medium text-[var(--pine)]"
            >
              Area: {state.neighborhood}
              <X className="h-3 w-3 opacity-70" />
            </button>
          )}
          {state.tags.map((tag) => {
            const label = TAG_OPTIONS.find((o) => o.value === tag)?.label ?? tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className="inline-flex items-center gap-1 rounded-[3px] border border-[var(--pine-border)] bg-[var(--pine-soft)] px-2 py-0.5 text-xs font-medium text-[var(--pine)]"
              >
                {label}
                <X className="h-3 w-3 opacity-70" />
              </button>
            );
          })}
          {hasAnyFilter && (
            <button
              type="button"
              onClick={() =>
                onChange({
                  category: 'all',
                  tags: [],
                  search: '',
                  city: 'all',
                  neighborhood: 'all',
                  savedOnly: false,
                })
              }
              className="px-2 py-0.5 text-xs text-[var(--ink-muted)] hover:text-[var(--ink)]"
            >
              Clear all
            </button>
          )}
        </div>
      )}

      {/* Expandable Commander & neighborhood preferences */}
      {drawerOpen && (
        <div className="space-y-3 rounded-md border border-[var(--rule)] bg-[var(--sheet)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              Refine spots
            </span>
            {hasAnyFilter && (
              <button
                type="button"
                onClick={() =>
                  onChange({
                    category: 'all',
                    tags: [],
                    search: '',
                    city: 'all',
                    neighborhood: 'all',
                    savedOnly: false,
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--rust)]"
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
                  className={`rounded-[3px] border px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'border-[var(--pine)] bg-[var(--pine)] text-[var(--sheet)]'
                      : 'border-[var(--rule)] bg-[var(--paper)]/55 text-[var(--ink-secondary)] hover:border-[var(--rule-strong)] hover:text-[var(--ink)]'
                  }`}
                >
                  {tag.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t border-[var(--rule)] pt-3 text-xs">
            <label className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
              <span className="font-mono-tabular text-[11px] uppercase text-[var(--ink-muted)]">
                Neighborhood
              </span>
              <select
                aria-label="Neighborhood"
                value={state.neighborhood}
                onChange={(e) => onChange({ neighborhood: e.target.value })}
                className="rounded-[3px] border border-[var(--rule-strong)] bg-[var(--paper)]/50 px-2.5 py-1 text-xs font-medium text-[var(--ink)] outline-none focus:border-[var(--pine)]"
              >
                <option value="all">All Fort Collins</option>
                {neighborhoods.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
            </label>

            {cities.length > 1 && (
              <label className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                <span className="font-mono-tabular text-[11px] uppercase text-[var(--ink-muted)]">
                  City
                </span>
                <select
                  aria-label="City"
                  value={state.city}
                  onChange={(e) => onChange({ city: e.target.value })}
                  className="rounded-[3px] border border-[var(--rule-strong)] bg-[var(--paper)]/50 px-2.5 py-1 text-xs font-medium text-[var(--ink)] outline-none"
                >
                  <option value="all">All Northern Colorado</option>
                  {cities.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
