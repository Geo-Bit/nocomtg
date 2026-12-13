import { CalendarSearch, Compass } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { FilterBar } from './components/FilterBar';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { NightPicker } from './components/NightPicker';
import { VenuePlanner } from './components/VenuePlanner';
import { VenueSection } from './components/VenueSection';
import { evaluateVenueAvailability, rankEvaluations } from './lib/availability';
import { filterVenues } from './lib/filters';
import type { SyncedEvent, SyncMeta, Venue } from './lib/schema';
import {
  parseFilterStateFromSearch,
  serializeFilterStateToSearch,
  type AppFilterState,
} from './lib/urlState';

export interface AppData {
  venues: Venue[];
  events: SyncedEvent[];
  meta: SyncMeta | null;
}

interface AppProps {
  initialData?: AppData;
  initialSearch?: string;
}

export function App({ initialData, initialSearch }: AppProps) {
  const [data, setData] = useState<AppData | null>(initialData ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filterState, setFilterState] = useState<AppFilterState>(() =>
    parseFilterStateFromSearch(initialSearch ?? window.location.search)
  );

  useEffect(() => {
    if (initialData) return;
    let cancelled = false;

    async function load() {
      try {
        const [venuesRes, eventsRes, metaRes] = await Promise.all([
          fetch('./data/venues.json'),
          fetch('./data/events.json'),
          fetch('./data/meta.json'),
        ]);
        if (!venuesRes.ok) throw new Error(`Failed to load venues (${venuesRes.status})`);
        const venues = (await venuesRes.json()) as Venue[];
        const events = eventsRes.ok ? ((await eventsRes.json()) as SyncedEvent[]) : [];
        const meta = metaRes.ok ? ((await metaRes.json()) as SyncMeta) : null;
        if (!cancelled) {
          setData({ venues, events, meta });
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load venue data');
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [initialData]);

  function updateFilterState(patch: Partial<AppFilterState>) {
    setFilterState((prev) => {
      const next = { ...prev, ...patch };
      const nextSearch = serializeFilterStateToSearch(next);
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState(null, '', `${window.location.pathname}${nextSearch}`);
      }
      return next;
    });
  }

  const cities = useMemo(() => {
    if (!data) return ['Fort Collins'];
    return Array.from(new Set(data.venues.map((v) => v.city))).sort();
  }, [data]);

  const grouped = useMemo(() => {
    if (!data) return { clear: [], check: [], conflict: [], totalMatched: 0 };

    const matchingVenues = filterVenues(data.venues, filterState);
    const query = {
      date: filterState.date,
      start: filterState.start,
      end: filterState.end,
    };

    const evaluated = matchingVenues.map((venue) =>
      evaluateVenueAvailability(
        venue,
        data.events,
        data.meta?.feeds[venue.id],
        query
      )
    );

    return {
      clear: rankEvaluations(evaluated.filter((e) => e.bucket === 'clear')),
      check: rankEvaluations(evaluated.filter((e) => e.bucket === 'check')),
      conflict: rankEvaluations(evaluated.filter((e) => e.bucket === 'conflict')),
      totalMatched: evaluated.length,
    };
  }, [data, filterState]);

  function inspectVenue(venueId: string) {
    updateFilterState({ mode: 'venue', venueId });
    if (typeof window !== 'undefined' && window.scrollTo) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function compareNight(date: string, start: string, end: string) {
    updateFilterState({ mode: 'night', date, start, end });
    if (typeof window !== 'undefined' && window.scrollTo) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F5F0] text-stone-900">
      <Header venueCount={data?.venues.length ?? 0} />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        {/* Clean two-pathway mode switcher */}
        <div
          className="inline-flex rounded-xl border border-stone-200/90 bg-white p-1 shadow-2xs"
          role="tablist"
          aria-label="Planning mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filterState.mode === 'night'}
            onClick={() => updateFilterState({ mode: 'night' })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              filterState.mode === 'night'
                ? 'bg-emerald-800 text-white shadow-2xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <CalendarSearch className="h-3.5 w-3.5" />
            By Night
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterState.mode === 'venue'}
            onClick={() =>
              updateFilterState({
                mode: 'venue',
                venueId:
                  filterState.venueId ||
                  data?.venues.find((v) => v.id === 'avogadros-number')?.id ||
                  data?.venues[0]?.id ||
                  '',
              })
            }
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              filterState.mode === 'venue'
                ? 'bg-emerald-800 text-white shadow-2xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            By Venue
          </button>
        </div>

        {loadError && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900"
          >
            Could not load venue directory: {loadError}
          </div>
        )}

        {!data && !loadError && (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-40 animate-pulse rounded-2xl border border-stone-200 bg-white/70"
              />
            ))}
          </div>
        )}

        {data && filterState.mode === 'venue' && (
          <VenuePlanner
            venues={data.venues}
            events={data.events}
            feeds={data.meta?.feeds}
            selectedVenueId={filterState.venueId}
            preference={filterState.pref}
            onSelectVenue={(venueId) => updateFilterState({ mode: 'venue', venueId })}
            onChangePreference={(pref) => updateFilterState({ pref })}
            onCompareNight={compareNight}
          />
        )}

        {data && filterState.mode === 'night' && (
          <>
            <NightPicker state={filterState} onChange={updateFilterState} />

            <FilterBar state={filterState} cities={cities} onChange={updateFilterState} />

            {grouped.totalMatched === 0 && (
              <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
                <p className="text-base font-semibold text-stone-900">
                  No venues match these filters
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Try clearing a Commander filter or broadening your search.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    updateFilterState({ category: 'all', tags: [], search: '', city: 'all' })
                  }
                  className="mt-4 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-900"
                >
                  Reset all filters
                </button>
              </div>
            )}

            {grouped.totalMatched > 0 && (
              <div className="space-y-8">
                <VenueSection
                  bucket="clear"
                  evaluations={grouped.clear}
                  selectedDate={filterState.date}
                  onInspectVenue={inspectVenue}
                />
                <VenueSection
                  bucket="check"
                  evaluations={grouped.check}
                  selectedDate={filterState.date}
                  onInspectVenue={inspectVenue}
                />
                <VenueSection
                  bucket="conflict"
                  evaluations={grouped.conflict}
                  selectedDate={filterState.date}
                  defaultCollapsed
                  onInspectVenue={inspectVenue}
                />
              </div>
            )}
          </>
        )}
      </main>

      <Footer meta={data?.meta ?? null} />
    </div>
  );
}

export default App;
