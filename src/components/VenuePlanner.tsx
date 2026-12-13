import {
  ArrowRight,
  Bookmark,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Flag,
  MapPin,
  Radio,
  Share2,
  Sparkles,
  Truck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatTime12Hour } from '../lib/availability';
import { getReportUpdateUrl } from '../lib/githubLinks';
import {
  DAY_LABELS,
  type FeedSyncEntry,
  type SyncedEvent,
  type Venue,
  type VenueCategory,
} from '../lib/schema';
import { formatLocalDateISO } from '../lib/urlState';
import {
  planVenueUpcomingDays,
  summarizeVenueWeeklyPattern,
  type VenueDayRecommendation,
  type VenueTimePreference,
} from '../lib/venuePlanner';

interface VenuePlannerProps {
  venues: Venue[];
  events: SyncedEvent[];
  feeds: Record<string, FeedSyncEntry> | undefined;
  selectedVenueId: string;
  preference: VenueTimePreference;
  savedIds: Set<string>;
  onToggleSave: (venueId: string) => void;
  onSelectVenue: (venueId: string) => void;
  onChangePreference: (pref: VenueTimePreference) => void;
  onCompareNight: (date: string, start: string, end: string) => void;
}

const CATEGORY_LABELS: Record<VenueCategory, string> = {
  brewery: 'Brewery',
  lgs: 'Game Store',
  cafe_bar: 'Cafe & Pub',
};

const QUICK_PICKS = [
  'avogadros-number',
  'tectonic-brewing',
  'haunted-game-cafe',
  'maxline-brewing',
  'alleycat-coffee-house',
  'dc-oakes-brewhouse',
];

const PREF_OPTIONS: Array<{ value: VenueTimePreference; label: string }> = [
  { value: 'any', label: 'Best times' },
  { value: 'evening', label: 'Evenings' },
  { value: 'afternoon', label: 'Afternoons' },
];

function formatDateRow(dateStr: string): { weekday: string; monthDay: string } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
  }).format(dt);
  const monthDay = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  }).format(dt);
  return { weekday, monthDay };
}

export function VenuePlanner({
  venues,
  events,
  feeds,
  selectedVenueId,
  preference,
  savedIds,
  onToggleSave,
  onSelectVenue,
  onChangePreference,
  onCompareNight,
}: VenuePlannerProps) {
  const [copied, setCopied] = useState(false);
  const [showAvoidDays, setShowAvoidDays] = useState(false);

  const selectedVenue = useMemo(() => {
    return (
      venues.find((v) => v.id === selectedVenueId) ??
      venues.find((v) => v.id === 'avogadros-number') ??
      venues[0] ??
      null
    );
  }, [venues, selectedVenueId]);

  const todayISO = useMemo(() => formatLocalDateISO(new Date()), []);

  const recommendations = useMemo(() => {
    if (!selectedVenue) return [];
    return planVenueUpcomingDays(
      selectedVenue,
      events,
      feeds?.[selectedVenue.id],
      todayISO,
      14,
      preference
    );
  }, [selectedVenue, events, feeds, todayISO, preference]);

  const weekly = useMemo(
    () => summarizeVenueWeeklyPattern(recommendations),
    [recommendations]
  );

  const goodDays = useMemo(
    () => recommendations.filter((r) => r.tier !== 'avoid'),
    [recommendations]
  );
  const avoidDays = useMemo(
    () => recommendations.filter((r) => r.tier === 'avoid'),
    [recommendations]
  );

  const groupedVenues = useMemo(() => {
    const groups: Record<VenueCategory, Venue[]> = {
      lgs: [],
      brewery: [],
      cafe_bar: [],
    };
    for (const v of venues) {
      groups[v.category].push(v);
    }
    return groups;
  }, [venues]);

  const quickPickVenues = useMemo(
    () =>
      QUICK_PICKS.map((id) => venues.find((v) => v.id === id)).filter(
        (v): v is Venue => Boolean(v)
      ),
    [venues]
  );

  async function handleShare() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  if (!selectedVenue) return null;

  const liveFeedVerified =
    selectedVenue.eventFeed.type !== 'none' && feeds?.[selectedVenue.id]?.status === 'ok';
  const isSaved = savedIds.has(selectedVenue.id);

  return (
    <div className="space-y-6">
      {/* Venue selector header */}
      <section aria-label="Venue selector" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-[30px] sm:leading-tight">
              Plan around a venue
            </h1>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Pick a spot you love to see its best open days and play windows for the next two weeks.
            </p>
          </div>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] transition hover:border-[var(--ink)]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[var(--pine)]" />
                Link copied
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                Share venue
              </>
            )}
          </button>
        </div>

        <div className="rounded-md border border-[var(--rule)] bg-[var(--sheet)] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label
              htmlFor="venue-planner-select"
              className="shrink-0 font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--ink-muted)]"
            >
              Venue
            </label>
            <select
              id="venue-planner-select"
              aria-label="Choose a venue"
              value={selectedVenue.id}
              onChange={(e) => {
                setShowAvoidDays(false);
                onSelectVenue(e.target.value);
              }}
              className="w-full rounded-[4px] border border-[var(--rule-strong)] bg-[var(--paper)]/55 px-3 py-2 text-sm font-semibold text-[var(--ink)] outline-none transition focus:border-[var(--pine)] focus:bg-[var(--sheet)] sm:max-w-md"
            >
              <optgroup label="Game Stores (LGS)">
                {groupedVenues.lgs.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} — {v.neighborhood}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Breweries & Taprooms">
                {groupedVenues.brewery.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} — {v.neighborhood}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Cafes & Pubs">
                {groupedVenues.cafe_bar.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} — {v.neighborhood}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {quickPickVenues.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--rule)] pt-3">
              <span className="mr-1 font-mono-tabular text-[11px] uppercase text-[var(--ink-muted)]">
                Popular:
              </span>
              {quickPickVenues.map((v) => {
                const active = v.id === selectedVenue.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setShowAvoidDays(false);
                      onSelectVenue(v.id);
                    }}
                    className={`rounded-[3px] px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? 'bg-[var(--pine)] text-[var(--sheet)]'
                        : 'bg-[var(--paper)] text-[var(--ink-secondary)] hover:bg-[var(--paper-deep)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {v.name.replace(/ Company$| & Eatery$| Coffee House$/, '')}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Selected venue editorial dossier */}
      <section className="rounded-md border border-[var(--rule)] bg-[var(--sheet)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[var(--ink)]">
                {selectedVenue.name}
              </h2>
              {selectedVenue.community?.tier === 'local_favorite' && (
                <span className="font-display text-xs italic text-[var(--copper)]">
                  Local favorite
                </span>
              )}
              {liveFeedVerified && (
                <span className="inline-flex items-center gap-1 font-mono-tabular text-[10px] font-medium text-[var(--pine)]">
                  <Radio className="h-3 w-3" />
                  SYNCED
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              {CATEGORY_LABELS[selectedVenue.category]} · {selectedVenue.neighborhood},{' '}
              {selectedVenue.city} ·{' '}
              <span className="font-mono-tabular">{weekly.typicalCloseRange}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => onToggleSave(selectedVenue.id)}
              className={`inline-flex items-center gap-1 rounded-[3px] border px-2 py-1 font-medium transition ${
                isSaved
                  ? 'border-[var(--copper-border)] bg-[var(--copper-soft)] text-[var(--copper)]'
                  : 'border-[var(--rule-strong)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
              {isSaved ? 'Saved' : 'Save'}
            </button>
            <a
              href={selectedVenue.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]"
            >
              <MapPin className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
              Map
            </a>
            {selectedVenue.calendarUrl && (
              <a
                href={selectedVenue.calendarUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]"
              >
                <CalendarDays className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                Calendar
                <ExternalLink className="h-3 w-3 opacity-60" />
              </a>
            )}
            <a
              href={getReportUpdateUrl(selectedVenue)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[var(--ink-muted)] hover:text-[var(--copper)]"
            >
              <Flag className="h-3 w-3" />
              Report update
            </a>
          </div>
        </div>

        {/* Weekly rhythm ledger bar */}
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 rounded-[4px] border border-[var(--rule)] bg-[var(--paper)]/65 px-3.5 py-2.5 text-xs">
          <div>
            <span className="font-mono-tabular text-[11px] font-semibold uppercase text-[var(--pine)]">
              Best days:{' '}
            </span>
            <span className="font-medium text-[var(--ink)]">
              {weekly.bestDays.length > 0
                ? weekly.bestDays.map((d) => DAY_LABELS[d]).join(', ')
                : 'Check individual dates below'}
            </span>
          </div>
          {weekly.avoidDays.length > 0 && (
            <div>
              <span className="font-mono-tabular text-[11px] font-semibold uppercase text-[var(--rust)]">
                Usually skip:{' '}
              </span>
              <span className="font-medium text-[var(--ink)]">
                {weekly.avoidDays.map((d) => DAY_LABELS[d]).join(', ')}
              </span>
            </div>
          )}
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
          {selectedVenue.mtgProfile.commanderNotes}
        </p>
      </section>

      {/* Recommended 14-day ledger */}
      <section aria-label="Recommended upcoming play windows" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-semibold tracking-tight text-[var(--ink)]">
              Recommended Windows (Next 14 Days)
            </h3>
            <p className="text-xs text-[var(--ink-muted)]">
              <span className="font-mono-tabular font-semibold text-[var(--pine)]">
                {goodDays.length}
              </span>{' '}
              open {goodDays.length === 1 ? 'day' : 'days'} found
              {!liveFeedVerified && selectedVenue.eventConfidence === 'check_calendar'
                ? ' · Glance at their calendar to confirm no one-off events'
                : ''}
            </p>
          </div>

          <div
            className="inline-flex rounded-[4px] border border-[var(--rule-strong)] bg-[var(--sheet)] p-0.5"
            role="group"
            aria-label="Preferred time of day"
          >
            {PREF_OPTIONS.map((opt) => {
              const active = preference === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangePreference(opt.value)}
                  className={`rounded-[3px] px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-[var(--ink)] text-[var(--sheet)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {goodDays.length === 0 ? (
          <div className="rounded-md border border-[var(--rule)] bg-[var(--sheet)] p-6 text-center text-xs text-[var(--ink-secondary)]">
            No {preference === 'evening' ? 'evening' : preference === 'afternoon' ? 'afternoon' : ''}{' '}
            play windows available in the next 14 days. Try switching to{' '}
            <button
              type="button"
              onClick={() => onChangePreference('any')}
              className="font-semibold text-[var(--pine)] underline"
            >
              Best times
            </button>
            .
          </div>
        ) : (
          <div className="overflow-hidden rounded-md border border-[var(--rule)] divide-y divide-[var(--rule)]">
            {goodDays.map((day) => (
              <DayRecommendationRow
                key={day.date}
                day={day}
                isToday={day.date === todayISO}
                onCompareNight={onCompareNight}
              />
            ))}
          </div>
        )}

        {/* Auto-compacted days to skip */}
        {avoidDays.length > 0 && (
          <div className="pt-1">
            <button
              type="button"
              aria-expanded={showAvoidDays}
              onClick={() => setShowAvoidDays((v) => !v)}
              className="flex w-full items-center justify-between gap-3 rounded-md border border-[var(--rule)] bg-[var(--sheet)]/80 px-4 py-3 text-left transition hover:border-[var(--rule-strong)] hover:bg-[var(--sheet)]"
            >
              <div className="flex items-center gap-2.5">
                {showAvoidDays ? (
                  <ChevronDown className="h-4 w-4 text-[var(--ink-muted)]" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[var(--ink-muted)]" />
                )}
                <span className="h-2 w-2 rounded-full bg-[var(--rust)]" />
                <span className="font-display text-base font-semibold text-[var(--ink)]">
                  Days to Skip
                </span>
                <span className="font-mono-tabular text-xs font-semibold text-[var(--rust)]">
                  ({avoidDays.length})
                </span>
              </div>
              <span className="font-mono-tabular text-xs font-medium text-[var(--ink-secondary)]">
                {showAvoidDays ? 'HIDE' : 'SHOW'}
              </span>
            </button>

            {showAvoidDays && (
              <div className="mt-2 overflow-hidden rounded-md border border-[var(--rule)] divide-y divide-[var(--rule)]">
                {avoidDays.map((day) => (
                  <DayRecommendationRow
                    key={day.date}
                    day={day}
                    isToday={day.date === todayISO}
                    onCompareNight={onCompareNight}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function DayRecommendationRow({
  day,
  isToday,
  onCompareNight,
}: {
  day: VenueDayRecommendation;
  isToday: boolean;
  onCompareNight: (date: string, start: string, end: string) => void;
}) {
  const { weekday, monthDay } = formatDateRow(day.date);

  const railClass =
    day.tier === 'great'
      ? 'bg-[var(--pine)]'
      : day.tier === 'possible'
        ? 'bg-[var(--copper)]'
        : 'bg-[var(--rust)]/70';

  return (
    <div className="relative flex flex-col justify-between gap-3 bg-[var(--sheet)] py-3.5 pl-5 pr-4 transition-colors hover:bg-[var(--sheet-hover)] sm:flex-row sm:items-center sm:pl-6">
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-[3px] ${railClass}`} />

      <div className="flex items-start gap-4">
        <div className="w-16 shrink-0 pt-0.5 font-mono-tabular">
          <div className="text-xs font-semibold uppercase text-[var(--ink)]">{weekday}</div>
          <div className="text-[11px] text-[var(--ink-muted)]">{isToday ? 'Today' : monthDay}</div>
        </div>

        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            {day.recommendedSlot ? (
              <span className="font-mono-tabular text-sm font-semibold text-[var(--ink)]">
                {formatTime12Hour(day.recommendedSlot.start)} –{' '}
                {formatTime12Hour(day.recommendedSlot.end)}
              </span>
            ) : (
              <span className="text-sm font-medium text-[var(--rust)]">{day.summary}</span>
            )}

            {day.recommendedSlot && (
              <span
                className={`font-display text-xs italic ${
                  day.tier === 'great' ? 'text-[var(--pine)]' : 'text-[var(--copper)]'
                }`}
              >
                {day.tier === 'great'
                  ? day.recommendedSlot.kind === 'afternoon'
                    ? 'Great afternoon'
                    : 'Great night'
                  : 'Short or busy'}
              </span>
            )}
          </div>

          {day.recommendedSlot && (
            <p className="text-xs text-[var(--ink-secondary)]">{day.summary}</p>
          )}

          {(day.foodTrucks.length > 0 || day.mtgEvents.length > 0) && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {day.mtgEvents.map((ev, i) => (
                <span
                  key={`mtg-${i}`}
                  className="inline-flex items-center gap-1 rounded-[3px] border border-[var(--plum-border)] bg-[var(--plum-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--plum)]"
                >
                  <Sparkles className="h-3 w-3" />
                  {ev.title}
                </span>
              ))}
              {day.foodTrucks.map((t, i) => (
                <span
                  key={`truck-${i}`}
                  className="inline-flex items-center gap-1 rounded-[3px] border border-[var(--copper-border)] bg-[#FAF1E9] px-2 py-0.5 text-[11px] font-medium text-[#8A3E1D]"
                >
                  <Truck className="h-3 w-3" />
                  {t.title}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {day.recommendedSlot && (
        <button
          type="button"
          onClick={() =>
            onCompareNight(day.date, day.recommendedSlot!.start, day.recommendedSlot!.end)
          }
          className="inline-flex shrink-0 items-center gap-1 self-end text-xs font-medium text-[var(--pine)] transition hover:text-[var(--pine-hover)] sm:self-center"
        >
          Compare night
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
