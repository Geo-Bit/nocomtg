import {
  ArrowRight,
  CalendarCheck,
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
  Star,
  Truck,
  Utensils,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatTime12Hour } from '../lib/availability';
import { resolveFoodTruckLink } from '../lib/foodTruckLinks';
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
  onSelectVenue: (venueId: string) => void;
  onChangePreference: (pref: VenueTimePreference) => void;
  onCompareNight: (date: string, start: string, end: string) => void;
}

const CATEGORY_LABELS: Record<VenueCategory, string> = {
  brewery: 'Brewery',
  lgs: 'Game Store',
  cafe_bar: 'Cafe & Bar',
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

  return (
    <div className="space-y-6">
      {/* Venue picker card */}
      <section
        aria-label="Venue selector"
        className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1">
            <label htmlFor="venue-planner-select" className="block text-xs font-medium text-stone-500">
              Pick a Fort Collins spot to see its best upcoming nights
            </label>
            <select
              id="venue-planner-select"
              aria-label="Choose a venue"
              value={selectedVenue.id}
              onChange={(e) => {
                setShowAvoidDays(false);
                onSelectVenue(e.target.value);
              }}
              className="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-sm font-semibold text-stone-900 outline-none transition focus:border-emerald-700 focus:bg-white sm:max-w-md"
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

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 self-start rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-500 transition hover:bg-stone-100 hover:text-stone-800 sm:self-center"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" />
                <span className="text-emerald-800">Copied link</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                Share venue
              </>
            )}
          </button>
        </div>

        {/* Popular quick-pick chips */}
        {quickPickVenues.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-stone-100 pt-3">
            <span className="mr-1 text-xs text-stone-400">Popular:</span>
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
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-emerald-800 text-white'
                      : 'bg-stone-100 text-stone-700 hover:bg-stone-200/80'
                  }`}
                >
                  {v.name.replace(/ Company$| & Eatery$| Coffee House$/, '')}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Selected venue overview */}
      <section className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold tracking-tight text-stone-900">
                {selectedVenue.name}
              </h2>
              {selectedVenue.community?.tier === 'local_favorite' && (
                <span className="inline-flex items-center gap-0.5 text-xs font-medium text-amber-700">
                  <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                  Favorite
                </span>
              )}
              {liveFeedVerified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                  <Radio className="h-3 w-3" />
                  Live calendar synced
                </span>
              )}
              {selectedVenue.reservations?.available && (
                <span
                  className="inline-flex items-center gap-1 rounded-full border border-teal-700/20 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-900"
                  title={selectedVenue.reservations.note ?? selectedVenue.reservations.label}
                >
                  <CalendarCheck className="h-3 w-3 text-teal-700" />
                  Reservable · {selectedVenue.reservations.label}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-stone-500">
              {CATEGORY_LABELS[selectedVenue.category]} · {selectedVenue.neighborhood},{' '}
              {selectedVenue.city} · {weekly.typicalCloseRange}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <a
              href={selectedVenue.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-stone-600 hover:text-stone-950"
            >
              <MapPin className="h-3.5 w-3.5 text-stone-400" />
              Directions
            </a>
            {selectedVenue.calendarUrl && (
              <a
                href={selectedVenue.calendarUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-stone-600 hover:text-stone-950"
              >
                <CalendarDays className="h-3.5 w-3.5 text-stone-400" />
                Calendar
                <ExternalLink className="h-3 w-3 opacity-60" />
              </a>
            )}
            {selectedVenue.menuUrl && (
              <a
                href={selectedVenue.menuUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-stone-600 hover:text-stone-950"
              >
                <Utensils className="h-3.5 w-3.5 text-stone-400" />
                Menu
                <ExternalLink className="h-3 w-3 opacity-60" />
              </a>
            )}
            {selectedVenue.reservations?.available && (
              <a
                href={selectedVenue.reservations.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-teal-800 hover:text-teal-950"
              >
                <CalendarCheck className="h-3.5 w-3.5" />
                Reserve
                <ExternalLink className="h-3 w-3 opacity-60" />
              </a>
            )}
            <a
              href={getReportUpdateUrl(selectedVenue)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-stone-500 hover:text-amber-800"
            >
              <Flag className="h-3 w-3" />
              Report update
            </a>
          </div>
        </div>

        {/* Weekly rhythm strip */}
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 rounded-xl bg-[#F7F5F0] px-3.5 py-2.5 text-xs">
          <div>
            <span className="font-semibold text-emerald-900">Best days: </span>
            <span className="text-stone-700">
              {weekly.bestDays.length > 0
                ? weekly.bestDays.map((d) => DAY_LABELS[d]).join(', ')
                : 'Check individual dates below'}
            </span>
          </div>
          {weekly.avoidDays.length > 0 && (
            <div>
              <span className="font-semibold text-rose-800">Usually skip: </span>
              <span className="text-stone-700">
                {weekly.avoidDays.map((d) => DAY_LABELS[d]).join(', ')}
              </span>
            </div>
          )}
        </div>

        <p className="mt-3 text-xs leading-relaxed text-stone-600">
          {selectedVenue.mtgProfile.commanderNotes}
        </p>
      </section>

      {/* Recommended upcoming 14 days */}
      <section aria-label="Recommended upcoming play windows" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold tracking-tight text-stone-900">
              Recommended Windows (Next 14 Days)
            </h3>
            <p className="text-xs text-stone-500">
              {goodDays.length} open {goodDays.length === 1 ? 'day' : 'days'} found
              {!liveFeedVerified && selectedVenue.eventConfidence === 'check_calendar'
                ? ' · Glance at their calendar to confirm no one-off events'
                : ''}
            </p>
          </div>

          <div
            className="inline-flex rounded-xl border border-stone-200 bg-white p-1 shadow-2xs"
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
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-stone-900 text-white'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {goodDays.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-xs text-stone-500">
            No {preference === 'evening' ? 'evening' : preference === 'afternoon' ? 'afternoon' : ''} play
            windows available in the next 14 days. Try switching to{' '}
            <button
              type="button"
              onClick={() => onChangePreference('any')}
              className="font-semibold text-emerald-800 underline"
            >
              Best times
            </button>
            .
          </div>
        ) : (
          <div className="space-y-2.5">
            {goodDays.map((day) => (
              <DayRecommendationRow
                key={day.date}
                day={day}
                venueWebsite={selectedVenue.website}
                isToday={day.date === todayISO}
                onCompareNight={onCompareNight}
              />
            ))}
          </div>
        )}

        {/* Auto-compacted days to avoid */}
        {avoidDays.length > 0 && (
          <div className="pt-2">
            <button
              type="button"
              aria-expanded={showAvoidDays}
              onClick={() => setShowAvoidDays((v) => !v)}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-stone-200/90 bg-white/80 px-4 py-3 text-left transition hover:border-stone-300 hover:bg-white"
            >
              <div className="flex items-center gap-2.5">
                {showAvoidDays ? (
                  <ChevronDown className="h-4 w-4 text-stone-400" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-stone-400" />
                )}
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                <span className="text-sm font-semibold text-stone-800">Days to Skip</span>
                <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs font-semibold text-stone-700">
                  {avoidDays.length}
                </span>
              </div>
              <span className="text-xs font-medium text-stone-500">
                {showAvoidDays ? 'Hide' : 'Show'}
              </span>
            </button>

            {showAvoidDays && (
              <div className="mt-2.5 space-y-2">
                {avoidDays.map((day) => (
                  <DayRecommendationRow
                    key={day.date}
                    day={day}
                    venueWebsite={selectedVenue.website}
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
  venueWebsite,
  isToday,
  onCompareNight,
}: {
  day: VenueDayRecommendation;
  venueWebsite: string;
  isToday: boolean;
  onCompareNight: (date: string, start: string, end: string) => void;
}) {
  const { weekday, monthDay } = formatDateRow(day.date);

  const dotClass =
    day.tier === 'great'
      ? 'bg-emerald-600'
      : day.tier === 'possible'
        ? 'bg-amber-500'
        : 'bg-rose-500';

  return (
    <div
      className={`flex flex-col justify-between gap-3 rounded-2xl border bg-white px-4 py-3.5 transition sm:flex-row sm:items-center ${
        day.tier === 'avoid'
          ? 'border-stone-200/70 opacity-85'
          : 'border-stone-200/90 shadow-2xs hover:border-stone-300'
      }`}
    >
      <div className="flex items-start gap-3.5">
        <div className="w-16 shrink-0 pt-0.5">
          <div className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${dotClass}`} />
            <span className="text-xs font-bold uppercase tracking-wide text-stone-900">
              {weekday}
            </span>
          </div>
          <p className="pl-3.5 text-xs text-stone-500">
            {isToday ? 'Today' : monthDay}
          </p>
        </div>

        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {day.recommendedSlot ? (
              <span className="text-sm font-semibold text-stone-900">
                {formatTime12Hour(day.recommendedSlot.start)} –{' '}
                {formatTime12Hour(day.recommendedSlot.end)}
              </span>
            ) : (
              <span className="text-sm font-semibold text-rose-800">{day.summary}</span>
            )}

            {day.recommendedSlot && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  day.tier === 'great'
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {day.tier === 'great'
                  ? day.recommendedSlot.kind === 'afternoon'
                    ? 'Great afternoon'
                    : 'Great night'
                  : 'Short / busy'}
              </span>
            )}
          </div>

          {day.recommendedSlot && <p className="text-xs text-stone-500">{day.summary}</p>}

          {(day.foodTrucks.length > 0 || day.mtgEvents.length > 0) && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {day.mtgEvents.map((ev, i) => (
                <span
                  key={`mtg-${i}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-900"
                >
                  <Sparkles className="h-3 w-3" />
                  {ev.title}
                </span>
              ))}
              {day.foodTrucks.map((t, i) => {
                const resolved = resolveFoodTruckLink(t.title, t.url, venueWebsite);
                return (
                  <a
                    key={`truck-${i}`}
                    href={resolved.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={
                      resolved.cuisine
                        ? `${t.title} — ${resolved.cuisine}`
                        : `Look up ${t.title} menu`
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-orange-200/80 bg-orange-50/80 px-2 py-0.5 text-[11px] font-medium text-orange-950 transition hover:border-orange-300 hover:bg-orange-100/80"
                  >
                    <Truck className="h-3 w-3 text-orange-700" />
                    <span className="underline decoration-orange-300 underline-offset-2">
                      {t.title}
                    </span>
                    {resolved.cuisine && (
                      <span className="hidden font-normal text-orange-900/75 sm:inline">
                        · {resolved.cuisine}
                      </span>
                    )}
                    <ExternalLink className="h-2.5 w-2.5 opacity-55" />
                  </a>
                );
              })}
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
          className="inline-flex shrink-0 items-center gap-1 self-end rounded-lg px-2.5 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-50 sm:self-center"
        >
          Compare night
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
