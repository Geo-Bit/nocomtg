import {
  AlertTriangle,
  Beer,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  ExternalLink,
  Flag,
  MapPin,
  Radio,
  Sparkles,
  Store,
  Users,
  Utensils,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import {
  formatTime12Hour,
  getDayKey,
  type EvaluatedEvent,
  type VenueEvaluation,
} from '../lib/availability';
import { getReportUpdateUrl } from '../lib/githubLinks';
import { DAY_KEYS, DAY_LABELS, type EventImpact, type VenueCategory } from '../lib/schema';

interface VenueCardProps {
  evaluation: VenueEvaluation;
  selectedDate: string;
}

const CATEGORY_META: Record<VenueCategory, { label: string; icon: typeof Beer }> = {
  brewery: { label: 'Brewery / Taproom', icon: Beer },
  lgs: { label: 'Game Store', icon: Store },
  cafe_bar: { label: 'Cafe / Bar', icon: Coffee },
};

const TABLE_LABELS = {
  spacious: 'Spacious (4–5+ mats)',
  medium: 'Medium tables',
  tight: 'Tight tables',
};

const FOOD_LABELS = {
  full_kitchen: 'Full kitchen',
  food_trucks: 'Food trucks',
  snacks: 'Snacks / light bites',
  byo_food: 'BYO food OK',
  none: 'No food',
};

const DRINK_LABELS = {
  beer_craft: 'Craft beer',
  full_bar: 'Full bar',
  coffee_tea: 'Coffee & tea',
  non_alcoholic_only: 'NA drinks',
};

const COST_LABELS = {
  free: 'Free open play',
  purchase_expected: 'Drink/food expected',
  table_fee: 'Table fee',
};

function eventBadgeClasses(impact: EventImpact): string {
  switch (impact) {
    case 'conflict':
      return 'border-rose-500/40 bg-rose-500/15 text-rose-200';
    case 'busy':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-200';
    case 'mtg_event':
      return 'border-violet-400/50 bg-violet-500/20 text-violet-200';
    case 'info':
      return 'border-sky-500/35 bg-sky-500/10 text-sky-200';
  }
}

function eventImpactLabel(impact: EventImpact): string {
  switch (impact) {
    case 'conflict':
      return 'Conflict';
    case 'busy':
      return 'Busy';
    case 'mtg_event':
      return 'MTG Event';
    case 'info':
      return 'Perk / Info';
  }
}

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

export function VenueCard({ evaluation, selectedDate }: VenueCardProps) {
  const [expanded, setExpanded] = useState(false);
  const { venue, bucket, dayHours, overlappingEvents, allEventsOnDate, liveFeedVerified, reason } =
    evaluation;

  const CatIcon = CATEGORY_META[venue.category].icon;
  const selectedDayKey = getDayKey(selectedDate);

  const borderAccent =
    bucket === 'clear'
      ? 'border-emerald-500/30 hover:border-emerald-400/50'
      : bucket === 'check'
        ? 'border-amber-500/30 hover:border-amber-400/50'
        : 'border-slate-800 hover:border-slate-700 opacity-90';

  const statusPill =
    bucket === 'clear' ? (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Clear
      </span>
    ) : bucket === 'check' ? (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
        <AlertTriangle className="h-3.5 w-3.5" />
        Check Calendar
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
        <XCircle className="h-3.5 w-3.5" />
        {evaluation.hoursStatus === 'closed' ? 'Closed' : 'Conflict'}
      </span>
    );

  return (
    <article
      className={`flex flex-col justify-between rounded-2xl border bg-slate-900/75 p-4 transition sm:p-5 ${borderAccent}`}
    >
      <div className="space-y-3">
        {/* Header row */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-white">{venue.name}</h3>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1 text-slate-300">
                <CatIcon className="h-3.5 w-3.5 text-emerald-400" />
                {CATEGORY_META[venue.category].label}
              </span>
              <span>·</span>
              <span>
                {venue.neighborhood}, {venue.city}
              </span>
              {liveFeedVerified && (
                <>
                  <span>·</span>
                  <span
                    className="inline-flex items-center gap-1 text-emerald-400"
                    title="Upcoming events synced nightly from this venue's public calendar feed"
                  >
                    <Radio className="h-3 w-3" />
                    Live feed
                  </span>
                </>
              )}
            </div>
          </div>
          <div className="shrink-0">{statusPill}</div>
        </div>

        {/* Availability summary & hours */}
        <div className="rounded-xl border border-slate-800/90 bg-slate-950/60 px-3 py-2.5 text-xs">
          <p className="font-medium text-slate-200">{reason}</p>
          <div className="mt-1 flex items-center gap-1.5 text-slate-400">
            <Clock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span>
              {DAY_LABELS[selectedDayKey]} hours:{' '}
              {dayHours
                ? `${formatTime12Hour(dayHours.open)} – ${formatTime12Hour(dayHours.close)}`
                : 'Closed'}
            </span>
          </div>
        </div>

        {/* Overlapping events for the chosen window */}
        {overlappingEvents.length > 0 && (
          <div className="space-y-1.5">
            {overlappingEvents.map((ev, idx) => (
              <div
                key={`${ev.title}-${ev.start}-${idx}`}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${eventBadgeClasses(ev.impact)}`}
              >
                <div className="flex items-center gap-1.5">
                  {ev.impact === 'mtg_event' && <Sparkles className="h-3.5 w-3.5 shrink-0" />}
                  <span className="font-semibold">{eventImpactLabel(ev.impact)}:</span>
                  <span>{ev.title}</span>
                </div>
                <span className="shrink-0 text-[11px] opacity-85">{formatEventTime(ev)}</span>
              </div>
            ))}
          </div>
        )}

        {/* Commander profile pills */}
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          <span
            className={`rounded-md border px-2 py-0.5 font-medium ${
              venue.mtgProfile.tableSize === 'spacious'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-700/80 bg-slate-800/70 text-slate-300'
            }`}
          >
            {TABLE_LABELS[venue.mtgProfile.tableSize]}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-800/70 px-2 py-0.5 text-slate-300">
            <Utensils className="h-3 w-3 text-slate-400" />
            {FOOD_LABELS[venue.mtgProfile.food]}
          </span>
          <span className="rounded-md border border-slate-700/80 bg-slate-800/70 px-2 py-0.5 text-slate-300">
            {DRINK_LABELS[venue.mtgProfile.drinks]}
          </span>
          <span className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-800/70 px-2 py-0.5 text-slate-300">
            <Users className="h-3 w-3 text-slate-400" />
            {venue.mtgProfile.allAges ? 'All ages' : '21+ evenings'}
          </span>
          <span className="rounded-md border border-slate-700/80 bg-slate-800/70 px-2 py-0.5 capitalize text-slate-300">
            {venue.mtgProfile.lighting} · {venue.mtgProfile.noise}
          </span>
          <span className="rounded-md border border-slate-700/80 bg-slate-800/70 px-2 py-0.5 text-slate-400">
            {COST_LABELS[venue.mtgProfile.cost]}
          </span>
        </div>
      </div>

      {/* Action footer */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={venue.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/60 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            <MapPin className="h-3.5 w-3.5 text-sky-400" />
            Directions
          </a>
          {venue.calendarUrl && (
            <a
              href={venue.calendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                bucket === 'check'
                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                  : 'border-slate-700/80 bg-slate-950/60 text-slate-300 hover:border-slate-500 hover:text-white'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Check Calendar
              <ExternalLink className="h-3 w-3 opacity-70" />
            </a>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
        >
          {expanded ? (
            <>
              Less <ChevronUp className="h-3.5 w-3.5" />
            </>
          ) : (
            <>
              Details <ChevronDown className="h-3.5 w-3.5" />
            </>
          )}
        </button>
      </div>

      {/* Expandable Commander notes, full hours & schedule */}
      {expanded && (
        <div className="mt-3 space-y-3 border-t border-slate-800/80 pt-3 text-xs text-slate-300">
          <div>
            <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              Commander Table Notes
            </h4>
            <p className="leading-relaxed text-slate-300">{venue.mtgProfile.commanderNotes}</p>
            {venue.mtgProfile.costNote && (
              <p className="mt-1 text-slate-400">{venue.mtgProfile.costNote}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Weekly Hours
              </h4>
              <ul className="space-y-0.5 text-[11px]">
                {DAY_KEYS.map((d) => {
                  const h = venue.hours[d];
                  const isSelected = d === selectedDayKey;
                  return (
                    <li
                      key={d}
                      className={`flex justify-between rounded px-1.5 py-0.5 ${
                        isSelected ? 'bg-emerald-500/15 font-semibold text-emerald-200' : 'text-slate-400'
                      }`}
                    >
                      <span>{DAY_LABELS[d]}</span>
                      <span>
                        {h ? `${formatTime12Hour(h.open)} – ${formatTime12Hour(h.close)}` : 'Closed'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="space-y-2">
              {allEventsOnDate.length > 0 && (
                <div>
                  <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    All Events on {selectedDate}
                  </h4>
                  <ul className="space-y-1 text-[11px]">
                    {allEventsOnDate.map((ev, i) => (
                      <li key={`${ev.title}-${i}`} className="text-slate-300">
                        <span className="font-medium text-slate-200">{ev.title}</span>{' '}
                        <span className="text-slate-500">({formatEventTime(ev)})</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {venue.recurringEvents.length > 0 && (
                <div>
                  <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Known Recurring Events
                  </h4>
                  <ul className="space-y-1 text-[11px] text-slate-400">
                    {venue.recurringEvents.map((rec, i) => (
                      <li key={`${rec.title}-${i}`}>
                        <span className="text-slate-200">{rec.title}</span> ·{' '}
                        {formatRecurringDay(rec.day, rec.weeksOfMonth)}{' '}
                        {formatTime12Hour(rec.start)}–{formatTime12Hour(rec.end)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
            <span>
              {venue.address} · Verified {venue.lastVerified}
            </span>
            <div className="flex items-center gap-3">
              <a
                href={venue.website}
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline"
              >
                Website ↗
              </a>
              <a
                href={getReportUpdateUrl(venue)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-slate-400 underline-offset-2 hover:text-amber-300 hover:underline"
              >
                <Flag className="h-3 w-3" />
                Report outdated info
              </a>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
