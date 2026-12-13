import { useEffect, useMemo, useState } from 'react';
import { FilterBar } from './components/FilterBar';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { NightPicker } from './components/NightPicker';
import { VenueDrawer } from './components/VenueDrawer';
import { VenuePlanner } from './components/VenuePlanner';
import { VenueSection } from './components/VenueSection';
import {
  evaluateVenueAvailability,
  rankEvaluations,
  type VenueEvaluation,
} from './lib/availability';
import { loadSavedVenueIds, persistSavedVenueIds } from './lib/favorites';
import { filterVenues } from './lib/filters';
import type { SyncedEvent, SyncMeta, Venue } from './lib/schema';
import {
  formatLocalDateISO,
  parseFilterStateFromSearch,
  serializeFilterStateToSearch,
  type AppFilterState,
  type ViewMode,
} from './lib/urlState';
import { computeWeekPulse } from './lib/weekPulse';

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
  const [savedVenueIds, setSavedVenueIds] = useState<string[]>(() => loadSavedVenueIds());
  const [drawerVenueId, setDrawerVenueId] = useState<string | null>(null);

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

  function toggleSaveVenue(venueId: string) {
    setSavedVenueIds((prev) => {
      const next = prev.includes(venueId)
        ? prev.filter((id) => id !== venueId)
        : [...prev, venueId];
      persistSavedVenueIds(next);
      return next;
    });
  }

  function handleChangeMode(mode: ViewMode) {
    setDrawerVenueId(null);
    if (mode === 'venue') {
      updateFilterState({
        mode: 'venue',
        venueId:
          filterState.venueId ||
          data?.venues.find((v) => v.id === 'avogadros-number')?.id ||
          data?.venues[0]?.id ||
          '',
      });
    } else {
      updateFilterState({ mode: 'night' });
    }
  }

  const savedSet = useMemo(() => new Set(savedVenueIds), [savedVenueIds]);

  const cities = useMemo(() => {
    if (!data) return ['Fort Collins'];
    return Array.from(new Set(data.venues.map((v) => v.city))).sort();
  }, [data]);

  const neighborhoods = useMemo(() => {
    if (!data) return [];
    return Array.from(new Set(data.venues.map((v) => v.neighborhood))).sort();
  }, [data]);

  const liveFeedCount = useMemo(() => {
    if (!data?.meta) return 0;
    return Object.values(data.meta.feeds).filter((f) => f.status === 'ok').length;
  }, [data]);

  const matchingVenues = useMemo(() => {
    if (!data) return [];
    return filterVenues(data.venues, filterState, savedVenueIds);
  }, [data, filterState, savedVenueIds]);

  const todayISO = useMemo(() => formatLocalDateISO(new Date()), []);

  const weekPulse = useMemo(() => {
    if (!data) return [];
    return computeWeekPulse(
      matchingVenues,
      data.events,
      data.meta?.feeds,
      todayISO,
      filterState.start,
      filterState.end,
      7
    );
  }, [data, matchingVenues, todayISO, filterState.start, filterState.end]);

  const grouped = useMemo(() => {
    if (!data) return { clear: [], check: [], conflict: [], all: [] as VenueEvaluation[], totalMatched: 0 };

    const query = {
      date: filterState.date,
      start: filterState.start,
      end: filterState.end,
    };

    const evaluated = matchingVenues.map((venue) =>
      evaluateVenueAvailability(venue, data.events, data.meta?.feeds[venue.id], query)
    );

    // Gently lift user-saved playgroup spots within their own bucket without breaking availability buckets
    const withSavedOrder = (list: VenueEvaluation[]) =>
      rankEvaluations(list).sort((a, b) => {
        const aSaved = savedSet.has(a.venue.id) ? 1 : 0;
        const bSaved = savedSet.has(b.venue.id) ? 1 : 0;
        if (bSaved !== aSaved) return bSaved - aSaved;
        return 0;
      });

    return {
      clear: withSavedOrder(evaluated.filter((e) => e.bucket === 'clear')),
      check: withSavedOrder(evaluated.filter((e) => e.bucket === 'check')),
      conflict: withSavedOrder(evaluated.filter((e) => e.bucket === 'conflict')),
      all: evaluated,
      totalMatched: evaluated.length,
    };
  }, [data, matchingVenues, filterState.date, filterState.start, filterState.end, savedSet]);

  const activeDrawerEvaluation = useMemo(() => {
    if (!drawerVenueId) return null;
    return grouped.all.find((e) => e.venue.id === drawerVenueId) ?? null;
  }, [drawerVenueId, grouped.all]);

  function inspectVenue(venueId: string) {
    setDrawerVenueId(null);
    updateFilterState({ mode: 'venue', venueId });
    if (typeof window !== 'undefined' && window.scrollTo) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function compareNight(date: string, start: string, end: string) {
    setDrawerVenueId(null);
    updateFilterState({ mode: 'night', date, start, end });
    if (typeof window !== 'undefined' && window.scrollTo) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  return (
    <div className="paper-canvas flex min-h-screen flex-col text-[var(--ink)]">
      <Header
        venueCount={data?.venues.length ?? 0}
        liveFeedCount={liveFeedCount}
        mode={filterState.mode}
        onChangeMode={handleChangeMode}
      />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-7 px-4 py-7 sm:px-6">
        {loadError && (
          <div
            role="alert"
            className="rounded-md border border-[var(--rust-border)] bg-[var(--rust-soft)] p-5 text-sm text-[var(--rust)]"
          >
            Could not load venue directory: {loadError}
          </div>
        )}

        {!data && !loadError && (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-md border border-[var(--rule)] bg-[var(--sheet)]/70"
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
            savedIds={savedSet}
            onToggleSave={toggleSaveVenue}
            onSelectVenue={(venueId) => updateFilterState({ mode: 'venue', venueId })}
            onChangePreference={(pref) => updateFilterState({ pref })}
            onCompareNight={compareNight}
          />
        )}

        {data && filterState.mode === 'night' && (
          <>
            <NightPicker
              state={filterState}
              weekPulse={weekPulse}
              onChange={updateFilterState}
            />

            <FilterBar
              state={filterState}
              cities={cities}
              neighborhoods={neighborhoods}
              savedCount={savedVenueIds.length}
              onChange={updateFilterState}
            />

            {grouped.totalMatched === 0 && (
              <div className="rounded-md border border-[var(--rule)] bg-[var(--sheet)] p-8 text-center">
                <p className="font-display text-lg font-semibold text-[var(--ink)]">
                  No venues match these filters
                </p>
                <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                  Try clearing a filter, switching neighborhoods, or broadening your search.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    updateFilterState({
                      category: 'all',
                      tags: [],
                      search: '',
                      city: 'all',
                      neighborhood: 'all',
                      savedOnly: false,
                    })
                  }
                  className="mt-4 rounded-[4px] bg-[var(--pine)] px-4 py-2 text-xs font-semibold text-[var(--sheet)] transition hover:bg-[var(--pine-hover)]"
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
                  reqStart={filterState.start}
                  reqEnd={filterState.end}
                  savedIds={savedSet}
                  onToggleSave={toggleSaveVenue}
                  onOpenDrawer={(ev) => setDrawerVenueId(ev.venue.id)}
                  onInspectVenue={inspectVenue}
                />
                <VenueSection
                  bucket="check"
                  evaluations={grouped.check}
                  selectedDate={filterState.date}
                  reqStart={filterState.start}
                  reqEnd={filterState.end}
                  savedIds={savedSet}
                  onToggleSave={toggleSaveVenue}
                  onOpenDrawer={(ev) => setDrawerVenueId(ev.venue.id)}
                  onInspectVenue={inspectVenue}
                />
                <VenueSection
                  bucket="conflict"
                  evaluations={grouped.conflict}
                  selectedDate={filterState.date}
                  reqStart={filterState.start}
                  reqEnd={filterState.end}
                  savedIds={savedSet}
                  defaultCollapsed
                  onToggleSave={toggleSaveVenue}
                  onOpenDrawer={(ev) => setDrawerVenueId(ev.venue.id)}
                  onInspectVenue={inspectVenue}
                />
              </div>
            )}
          </>
        )}
      </main>

      <Footer meta={data?.meta ?? null} />

      <VenueDrawer
        evaluation={activeDrawerEvaluation}
        selectedDate={filterState.date}
        reqStart={filterState.start}
        reqEnd={filterState.end}
        isSaved={activeDrawerEvaluation ? savedSet.has(activeDrawerEvaluation.venue.id) : false}
        onToggleSave={toggleSaveVenue}
        onClose={() => setDrawerVenueId(null)}
        onInspectVenue={inspectVenue}
      />
    </div>
  );
}

export default App;
