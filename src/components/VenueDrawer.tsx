import {
  ArrowRight,
  Bookmark,
  CalendarDays,
  Check,
  Copy,
  ExternalLink,
  Flag,
  MapPin,
  Radio,
  Truck,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  formatTime12Hour,
  getDayKey,
  type EvaluatedEvent,
  type VenueEvaluation,
} from '../lib/availability';
import { getReportUpdateUrl } from '../lib/githubLinks';
import { DAY_KEYS, DAY_LABELS, type VenueCategory } from '../lib/schema';
import { buildPodPitch } from '../lib/timeline';
import { TimelineBar } from './TimelineBar';

interface VenueDrawerProps {
  evaluation: VenueEvaluation | null;
  selectedDate: string;
  reqStart: string;
  reqEnd: string;
  isSaved: boolean;
  onToggleSave: (venueId: string) => void;
  onClose: () => void;
  onInspectVenue: (venueId: string) => void;
}

const CATEGORY_LABELS: Record<VenueCategory, string> = {
  brewery: 'Brewery / Taproom',
  lgs: 'Local Game Store',
  cafe_bar: 'Cafe & Pub',
};

const COST_LABELS = {
  free: 'Free open play',
  purchase_expected: 'Drink or food expected',
  table_fee: 'Table fee',
};

function formatEventTime(ev: EvaluatedEvent): string {
  if (ev.allDay) return 'All day';
  return `${formatTime12Hour(ev.start)}–${formatTime12Hour(ev.end)}`;
}

function formatRecurringDay(day: string, weeks?: number[]): string {
  const dayLabel = DAY_LABELS[day as keyof typeof DAY_LABELS] ?? day;
  if (!weeks || weeks.length === 0) return `Every ${dayLabel}`;
  const ord = (n: number) =>
    n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
  return `${weeks.map(ord).join('/')} ${dayLabel}`;
}

export function VenueDrawer({
  evaluation,
  selectedDate,
  reqStart,
  reqEnd,
  isSaved,
  onToggleSave,
  onClose,
  onInspectVenue,
}: VenueDrawerProps) {
  const [pitchCopied, setPitchCopied] = useState(false);

  useEffect(() => {
    if (!evaluation) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [evaluation, onClose]);

  if (!evaluation) return null;

  const { venue, dayHours, allEventsOnDate, liveFeedVerified, reason } = evaluation;
  const selectedDayKey = getDayKey(selectedDate);

  async function handleCopyPitch() {
    if (!evaluation) return;
    try {
      await navigator.clipboard.writeText(buildPodPitch(evaluation, selectedDate, reqStart, reqEnd));
      setPitchCopied(true);
      setTimeout(() => setPitchCopied(false), 1800);
    } catch {
      setPitchCopied(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1C1915]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-venue-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-drawer-in flex h-full w-full max-w-lg flex-col overflow-y-auto border-l border-[var(--rule-strong)] bg-[var(--sheet)] shadow-2xl">
        {/* Top bar */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--rule)] bg-[var(--sheet)]/95 px-5 py-3.5 backdrop-blur-sm">
          <span className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            Field Note · {venue.neighborhood}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleSave(venue.id)}
              className={`inline-flex items-center gap-1 rounded-[3px] border px-2.5 py-1 text-xs font-medium transition ${
                isSaved
                  ? 'border-[var(--copper-border)] bg-[var(--copper-soft)] text-[var(--copper)]'
                  : 'border-[var(--rule-strong)] bg-[var(--paper)]/60 text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
              {isSaved ? 'Saved' : 'Save'}
            </button>
            <button
              type="button"
              aria-label="Close field notes"
              onClick={onClose}
              className="rounded-[3px] p-1.5 text-[var(--ink-muted)] transition hover:bg-[var(--paper)] hover:text-[var(--ink)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 px-5 py-6 sm:px-6">
          {/* Title & summary */}
          <div>
            <h2
              id="drawer-venue-title"
              className="font-display text-2xl font-semibold tracking-tight text-[var(--ink)]"
            >
              {venue.name}
            </h2>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              {CATEGORY_LABELS[venue.category]} · {venue.address}
            </p>
            {liveFeedVerified && (
              <p className="mt-2 inline-flex items-center gap-1.5 font-mono-tabular text-[11px] text-[var(--pine)]">
                <Radio className="h-3 w-3" />
                LIVE CALENDAR SYNCED NIGHTLY
              </p>
            )}
          </div>

          {/* Selected night timeline */}
          <div className="space-y-2.5 rounded-md border border-[var(--rule)] bg-[var(--paper)]/55 p-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                {selectedDate} · {formatTime12Hour(reqStart)}–{formatTime12Hour(reqEnd)}
              </span>
            </div>
            <p className="text-sm font-medium text-[var(--ink)]">{reason}</p>
            <TimelineBar
              dayHours={dayHours}
              events={allEventsOnDate}
              reqStart={reqStart}
              reqEnd={reqEnd}
            />
          </div>

          {/* Primary quick actions */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onInspectVenue(venue.id);
              }}
              className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--pine)] px-3.5 py-2 text-xs font-semibold text-[var(--sheet)] transition hover:bg-[var(--pine-hover)]"
            >
              See next 14 open nights
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleCopyPitch}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--rule-strong)] bg-[var(--sheet)] px-3 py-2 text-xs font-medium text-[var(--ink)] transition hover:border-[var(--ink)]"
            >
              {pitchCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--pine)]" />
                  Pitch copied!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                  Copy pod pitch
                </>
              )}
            </button>
          </div>

          {/* Community highlight pull-quote */}
          {venue.community?.highlight && (
            <blockquote className="border-l-2 border-[var(--copper)] bg-[var(--copper-soft)]/60 py-2.5 pl-4 pr-3">
              <p className="font-display text-sm italic leading-relaxed text-[var(--ink)]">
                {venue.community.highlight}
              </p>
              {venue.community.source && (
                <footer className="mt-1 font-mono-tabular text-[10px] uppercase tracking-wider text-[var(--copper)]">
                  — {venue.community.source}
                </footer>
              )}
            </blockquote>
          )}

          {/* Commander table notes */}
          <div className="space-y-1.5">
            <h3 className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              Commander Table Notes
            </h3>
            <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
              {venue.mtgProfile.commanderNotes}
            </p>
            {venue.mtgProfile.costNote && (
              <p className="text-xs text-[var(--ink-muted)]">
                {COST_LABELS[venue.mtgProfile.cost]} — {venue.mtgProfile.costNote}
              </p>
            )}
          </div>

          {/* Scheduled on selected date */}
          {allEventsOnDate.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                Scheduled on {selectedDate}
              </h3>
              <ul className="divide-y divide-[var(--rule)] rounded-md border border-[var(--rule)] bg-[var(--paper)]/40 text-xs">
                {allEventsOnDate.map((ev, i) => (
                  <li key={`${ev.title}-${i}`} className="flex items-center justify-between gap-2 px-3 py-2">
                    <span className="font-medium text-[var(--ink)]">{ev.title}</span>
                    <span className="shrink-0 font-mono-tabular text-[11px] text-[var(--ink-muted)]">
                      {formatEventTime(ev)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Weekly hours ledger */}
          <div className="space-y-2">
            <h3 className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              Weekly Hours
            </h3>
            <ul className="divide-y divide-[var(--rule)] rounded-md border border-[var(--rule)] text-xs">
              {DAY_KEYS.map((d) => {
                const h = venue.hours[d];
                const isSelected = d === selectedDayKey;
                return (
                  <li
                    key={d}
                    className={`flex items-center justify-between px-3 py-1.5 ${
                      isSelected
                        ? 'bg-[var(--pine-soft)] font-semibold text-[var(--pine)]'
                        : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    <span className="font-mono-tabular uppercase">{DAY_LABELS[d]}</span>
                    <span className="font-mono-tabular">
                      {h ? `${formatTime12Hour(h.open)} – ${formatTime12Hour(h.close)}` : 'Closed'}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Recurring schedule */}
          {venue.recurringEvents.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-mono-tabular text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                Known Weekly / Monthly Events
              </h3>
              <ul className="space-y-1.5 text-xs text-[var(--ink-secondary)]">
                {venue.recurringEvents.map((rec, i) => (
                  <li key={`${rec.title}-${i}`} className="flex flex-wrap justify-between gap-1">
                    <span className="font-medium text-[var(--ink)]">{rec.title}</span>
                    <span className="font-mono-tabular text-[11px] text-[var(--ink-muted)]">
                      {formatRecurringDay(rec.day, rec.weeksOfMonth)} · {formatTime12Hour(rec.start)}–
                      {formatTime12Hour(rec.end)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* External links & verification footer */}
          <div className="space-y-3 border-t border-[var(--rule)] pt-4 text-xs">
            <div className="flex flex-wrap gap-4">
              <a
                href={venue.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[var(--ink)] hover:text-[var(--pine)]"
              >
                <MapPin className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                Directions
              </a>
              {venue.calendarUrl && (
                <a
                  href={venue.calendarUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[var(--ink)] hover:text-[var(--pine)]"
                >
                  <CalendarDays className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                  Official Calendar
                  <ExternalLink className="h-3 w-3 opacity-60" />
                </a>
              )}
              {venue.foodTruckUrl && (
                <a
                  href={venue.foodTruckUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[var(--ink)] hover:text-[var(--pine)]"
                >
                  <Truck className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                  Food Trucks
                </a>
              )}
              <a
                href={venue.website}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)]"
              >
                Website ↗
              </a>
            </div>

            <div className="flex items-center justify-between font-mono-tabular text-[11px] text-[var(--ink-muted)]">
              <span>VERIFIED {venue.lastVerified}</span>
              <a
                href={getReportUpdateUrl(venue)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-sans text-[var(--ink-secondary)] hover:text-[var(--copper)] hover:underline"
              >
                <Flag className="h-3 w-3" />
                Report outdated info
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
