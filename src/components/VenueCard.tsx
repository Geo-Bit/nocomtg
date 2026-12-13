import {
  ArrowRight,
  Bookmark,
  CalendarDays,
  Check,
  Copy,
  MapPin,
  Radio,
  Sparkles,
  Truck,
} from 'lucide-react';
import { useState } from 'react';
import {
  formatMinutesShort,
  formatTime12Hour,
  type EvaluatedEvent,
  type VenueEvaluation,
} from '../lib/availability';
import type { EventImpact, VenueCategory } from '../lib/schema';
import { buildPodPitch } from '../lib/timeline';
import { TimelineBar } from './TimelineBar';

interface VenueCardProps {
  evaluation: VenueEvaluation;
  selectedDate: string;
  reqStart: string;
  reqEnd: string;
  isSaved: boolean;
  onToggleSave: (venueId: string) => void;
  onOpenDrawer: (evaluation: VenueEvaluation) => void;
  onInspectVenue: (venueId: string) => void;
}

const CATEGORY_LABELS: Record<VenueCategory, string> = {
  brewery: 'Brewery',
  lgs: 'Game Store',
  cafe_bar: 'Cafe & Pub',
};

const TABLE_SHORT = {
  spacious: 'Big tables',
  medium: 'Medium tables',
  tight: 'Tight tables',
};

const FOOD_SHORT = {
  full_kitchen: 'Full kitchen',
  food_trucks: 'Food trucks',
  snacks: 'Light bites',
  byo_food: 'BYO food',
  none: 'No food',
};

function calloutStyle(impact: EventImpact): string {
  switch (impact) {
    case 'conflict':
      return 'border-[var(--rust-border)] bg-[var(--rust-soft)] text-[var(--rust)]';
    case 'busy':
      return 'border-[var(--copper-border)] bg-[var(--copper-soft)] text-[var(--copper)]';
    case 'mtg_event':
      return 'border-[var(--plum-border)] bg-[var(--plum-soft)] text-[var(--plum)]';
    case 'food_truck':
      return 'border-[var(--copper-border)] bg-[#FAF1E9] text-[#8A3E1D]';
    case 'info':
      return 'border-[var(--rule)] bg-[var(--paper)]/70 text-[var(--ink-secondary)]';
  }
}

function formatEventTime(ev: EvaluatedEvent): string {
  if (ev.allDay) return 'All day';
  return `${formatTime12Hour(ev.start)}–${formatTime12Hour(ev.end)}`;
}

export function VenueCard({
  evaluation,
  selectedDate,
  reqStart,
  reqEnd,
  isSaved,
  onToggleSave,
  onOpenDrawer,
  onInspectVenue,
}: VenueCardProps) {
  const [pitchCopied, setPitchCopied] = useState(false);

  const {
    venue,
    bucket,
    hoursStatus,
    dayHours,
    earlyCloseMinutes,
    overlappingEvents,
    allEventsOnDate,
    liveFeedVerified,
  } = evaluation;

  const foodTrucksToday = allEventsOnDate.filter((e) => e.impact === 'food_truck');
  const primaryOverlaps = overlappingEvents.filter((e) => e.impact !== 'food_truck');

  const railColor =
    bucket === 'clear'
      ? 'bg-[var(--pine)]'
      : bucket === 'check'
        ? 'bg-[var(--copper)]'
        : 'bg-[var(--rust)]/70';

  const statusLabel =
    bucket === 'clear'
      ? `OPEN TILL ${formatTime12Hour(dayHours!.close)}`
      : bucket === 'check'
        ? hoursStatus === 'partial' && earlyCloseMinutes > 0
          ? `CLOSES ${formatTime12Hour(dayHours!.close)} (${formatMinutesShort(earlyCloseMinutes)} EARLY)`
          : `OPEN TILL ${formatTime12Hour(dayHours!.close)}`
        : hoursStatus === 'closed'
          ? 'CLOSED'
          : hoursStatus === 'closes_too_early'
            ? `CLOSES ${formatTime12Hour(dayHours!.close)}`
            : 'EVENT CONFLICT';

  const statusColor =
    bucket === 'clear'
      ? 'text-[var(--pine)]'
      : bucket === 'check'
        ? 'text-[var(--copper)]'
        : 'text-[var(--rust)]';

  const metaLine = [
    CATEGORY_LABELS[venue.category],
    venue.neighborhood,
    TABLE_SHORT[venue.mtgProfile.tableSize],
    FOOD_SHORT[venue.mtgProfile.food],
    `${venue.mtgProfile.lighting} · ${venue.mtgProfile.noise}`,
  ].join(' · ');

  async function handleCopyPitch() {
    try {
      await navigator.clipboard.writeText(buildPodPitch(evaluation, selectedDate, reqStart, reqEnd));
      setPitchCopied(true);
      setTimeout(() => setPitchCopied(false), 1800);
    } catch {
      setPitchCopied(false);
    }
  }

  return (
    <article className="group relative bg-[var(--sheet)] transition-colors hover:bg-[var(--sheet-hover)]">
      {/* Crisp architectural left status rail */}
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-[3px] ${railColor}`}
      />

      <div className="grid grid-cols-1 gap-4 py-4 pl-5 pr-4 sm:py-5 sm:pl-6 sm:pr-5 lg:grid-cols-12 lg:items-center lg:gap-6">
        {/* Left editorial column (7/12) */}
        <div className="min-w-0 space-y-2 lg:col-span-7">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <button
                  type="button"
                  onClick={() => onOpenDrawer(evaluation)}
                  className="text-left font-display text-[19px] font-semibold leading-snug tracking-tight text-[var(--ink)] underline-offset-4 transition hover:text-[var(--pine)] hover:underline"
                >
                  {venue.name}
                </button>
                {venue.community?.tier === 'local_favorite' && (
                  <span className="font-display text-xs italic text-[var(--copper)]">
                    Local favorite
                  </span>
                )}
                {venue.community?.tier === 'hidden_gem' && (
                  <span className="font-display text-xs italic text-[var(--pine)]">
                    Hidden gem
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">{metaLine}</p>
            </div>

            <button
              type="button"
              aria-label={isSaved ? `Remove ${venue.name} from saved` : `Save ${venue.name}`}
              aria-pressed={isSaved}
              onClick={() => onToggleSave(venue.id)}
              className={`shrink-0 rounded-[3px] p-1.5 transition ${
                isSaved
                  ? 'text-[var(--copper)] hover:bg-[var(--copper-soft)]'
                  : 'text-[var(--ink-muted)]/60 hover:bg-[var(--paper)] hover:text-[var(--ink)]'
              }`}
              title={isSaved ? 'Saved to your playgroup spots' : 'Save to your playgroup spots'}
            >
              <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
            </button>
          </div>

          {/* High-signal event & food truck callouts */}
          {(primaryOverlaps.length > 0 || foodTrucksToday.length > 0) && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {primaryOverlaps.map((ev, idx) => (
                <span
                  key={`${ev.title}-${ev.start}-${idx}`}
                  className={`inline-flex items-center gap-1.5 rounded-[3px] border px-2 py-0.5 text-xs font-medium ${calloutStyle(ev.impact)}`}
                >
                  {ev.impact === 'mtg_event' && <Sparkles className="h-3 w-3 shrink-0" />}
                  <span>{ev.title}</span>
                  <span className="font-mono-tabular text-[11px] opacity-80">
                    {formatEventTime(ev)}
                  </span>
                </span>
              ))}
              {foodTrucksToday.map((truck, idx) => (
                <span
                  key={`${truck.title}-${idx}`}
                  className={`inline-flex items-center gap-1.5 rounded-[3px] border px-2 py-0.5 text-xs font-medium ${calloutStyle('food_truck')}`}
                >
                  <Truck className="h-3 w-3 shrink-0" />
                  <span>{truck.title}</span>
                  <span className="font-mono-tabular text-[11px] opacity-75">
                    {formatEventTime(truck)}
                  </span>
                </span>
              ))}
            </div>
          )}

          {/* Quiet editorial action links */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs text-[var(--ink-muted)]">
            <button
              type="button"
              onClick={() => onOpenDrawer(evaluation)}
              className="font-medium text-[var(--ink)] transition hover:text-[var(--pine)]"
            >
              Field notes
            </button>
            <button
              type="button"
              onClick={() => onInspectVenue(venue.id)}
              className="inline-flex items-center gap-0.5 font-medium text-[var(--pine)] transition hover:text-[var(--pine-hover)]"
            >
              Best nights
              <ArrowRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={handleCopyPitch}
              className="inline-flex items-center gap-1 transition hover:text-[var(--ink)]"
            >
              {pitchCopied ? (
                <>
                  <Check className="h-3 w-3 text-[var(--pine)]" />
                  <span className="text-[var(--pine)]">Pitch copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy pitch
                </>
              )}
            </button>
            <a
              href={venue.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 transition hover:text-[var(--ink)]"
            >
              <MapPin className="h-3 w-3" />
              Map
            </a>
            {venue.calendarUrl && (
              <a
                href={venue.calendarUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1 transition ${
                  bucket === 'check'
                    ? 'font-medium text-[var(--copper)] hover:underline'
                    : 'hover:text-[var(--ink)]'
                }`}
              >
                <CalendarDays className="h-3 w-3" />
                Calendar
              </a>
            )}
          </div>
        </div>

        {/* Right timetable column (5/12) */}
        <div className="space-y-2 border-t border-[var(--rule)]/70 pt-3 lg:col-span-5 lg:border-t-0 lg:pt-0">
          <div className="flex items-center justify-between gap-2 font-mono-tabular text-[11px]">
            <span className={`font-semibold tracking-tight ${statusColor}`}>{statusLabel}</span>
            {liveFeedVerified ? (
              <span
                className="inline-flex items-center gap-1 text-[10px] text-[var(--pine)]"
                title="Upcoming events synced nightly from this venue's public feed"
              >
                <Radio className="h-3 w-3" />
                SYNCED
              </span>
            ) : bucket === 'check' && hoursStatus === 'open_full' && primaryOverlaps.length === 0 ? (
              <span className="text-[10px] text-[var(--copper)]">CHECK CAL</span>
            ) : null}
          </div>

          <TimelineBar
            dayHours={dayHours}
            events={allEventsOnDate}
            reqStart={reqStart}
            reqEnd={reqEnd}
            compact
          />
        </div>
      </div>
    </article>
  );
}
