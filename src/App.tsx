import { useEffect, useMemo, useState } from 'react';
import { FilterBar } from './components/FilterBar';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { NightPicker } from './components/NightPicker';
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

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F5F0] text-stone-900">
      <Header venueCount={data?.venues.length ?? 0} />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        <NightPicker state={filterState} onChange={updateFilterState} />

        <FilterBar state={filterState} cities={cities} onChange={updateFilterState} />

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

        {data && grouped.totalMatched === 0 && (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
            <p className="text-base font-semibold text-stone-900">No venues match these filters</p>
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

        {data && grouped.totalMatched > 0 && (
          <div className="space-y-8">
            <VenueSection
              bucket="clear"
              evaluations={grouped.clear}
              selectedDate={filterState.date}
            />
            <VenueSection
              bucket="check"
              evaluations={grouped.check}
              selectedDate={filterState.date}
            />
            <VenueSection
              bucket="conflict"
              evaluations={grouped.conflict}
              selectedDate={filterState.date}
              defaultCollapsed
            />
          </div>
        )}
      </main>

      <Footer meta={data?.meta ?? null} />
    </div>
  );
}

export default App;
