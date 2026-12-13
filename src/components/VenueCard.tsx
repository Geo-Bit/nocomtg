import {
  CalendarCheck,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Flag,
  MapPin,
  Radio,
  Sparkles,
  Star,
  Truck,
  Utensils,
} from 'lucide-react';
import { useState } from 'react';
import {
  formatMinutesShort,
  formatTime12Hour,
  getDayKey,
  type EvaluatedEvent,
  type VenueEvaluation,
} from '../lib/availability';
import { resolveFoodTruckLink } from '../lib/foodTruckLinks';
import { getReportUpdateUrl } from '../lib/githubLinks';
import { DAY_KEYS, DAY_LABELS, type EventImpact, type VenueCategory } from '../lib/schema';

interface VenueCardProps {
  evaluation: VenueEvaluation;
  selectedDate: string;
  onInspectVenue?: (venueId: string) => void;
}

const CATEGORY_LABELS: Record<VenueCategory, string> = {
  brewery: 'Brewery',
  lgs: 'Game Store',
  cafe_bar: 'Cafe & Bar',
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

function eventRowClasses(impact: EventImpact): string {
  switch (impact) {
    case 'conflict':
      return 'bg-rose-50 text-rose-900 border-rose-200/80';
    case 'busy':
      return 'bg-amber-50 text-amber-900 border-amber-200/80';
    case 'mtg_event':
      return 'bg-violet-50 text-violet-900 border-violet-200/80';
    case 'food_truck':
      return 'bg-orange-50/80 text-orange-950 border-orange-200/70';
    case 'info':
      return 'bg-stone-50 text-stone-700 border-stone-200/80';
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

export function VenueCard({ evaluation, selectedDate, onInspectVenue }: VenueCardProps) {
  const [expanded, setExpanded] = useState(false);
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

  const selectedDayKey = getDayKey(selectedDate);

  // Also show any food truck scheduled for the venue today even if its listed end is slightly before window end
  const foodTrucksToday = allEventsOnDate.filter((e) => e.impact === 'food_truck');
  const primaryOverlaps = overlappingEvents.filter((e) => e.impact !== 'food_truck');

  const statusBadge =
    bucket === 'clear' ? (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
          hoursStatus === 'partial' ? 'text-amber-800' : 'text-emerald-800'
        }`}
      >
        <span
          className={`h-2 w-2 rounded-full ${
            hoursStatus === 'partial' ? 'bg-amber-500' : 'bg-emerald-600'
          }`}
        />
        {hoursStatus === 'partial' && earlyCloseMinutes > 0
          ? `Closes ${formatTime12Hour(dayHours!.close)} (${formatMinutesShort(earlyCloseMinutes)} early)`
          : `Open till ${formatTime12Hour(dayHours!.close)}`}
      </span>
    ) : bucket === 'check' ? (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
        <span className="h-2 w-2 rounded-full bg-amber-500" />
        {hoursStatus === 'partial' && earlyCloseMinutes > 0
          ? `Closes ${formatTime12Hour(dayHours!.close)} (${formatMinutesShort(earlyCloseMinutes)} early)`
          : `Open till ${formatTime12Hour(dayHours!.close)}`}
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-800">
        <span className="h-2 w-2 rounded-full bg-rose-500" />
        {hoursStatus === 'closed'
          ? 'Closed'
          : hoursStatus === 'closes_too_early'
            ? `Closes ${formatTime12Hour(dayHours!.close)}`
            : 'Conflict'}
      </span>
    );

  const metaPrefix = [
    CATEGORY_LABELS[venue.category],
    venue.neighborhood,
    TABLE_SHORT[venue.mtgProfile.tableSize],
  ].join(' · ');

  const foodLabel = FOOD_SHORT[venue.mtgProfile.food];
  const ageLabel = venue.mtgProfile.allAges ? 'All ages' : '21+ evenings';

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs transition hover:border-stone-300 hover:shadow-sm">
      <div className="space-y-3">
        {/* Title + clean status */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] font-semibold tracking-tight text-stone-900">
                {venue.name}
              </h3>
              {venue.community?.tier === 'local_favorite' && (
                <span
                  className="inline-flex items-center gap-0.5 text-[11px] font-medium text-amber-700"
                  title={venue.community.highlight ?? 'Local favorite'}
                >
                  <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                  Favorite
                </span>
              )}
              {venue.community?.tier === 'hidden_gem' && (
                <span className="text-[11px] font-medium text-emerald-700">Hidden gem</span>
              )}
              {venue.reservations?.available && (
                <span
                  className="inline-flex items-center gap-1 rounded-full border border-teal-700/20 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-900"
                  title={venue.reservations.note ?? venue.reservations.label}
                >
                  <CalendarCheck className="h-3 w-3 text-teal-700" />
                  Reservable
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-stone-500">
              {metaPrefix} ·{' '}
              {venue.menuUrl ? (
                <a
                  href={venue.menuUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-stone-700 underline decoration-stone-300 underline-offset-2 transition hover:text-emerald-900 hover:decoration-emerald-700"
                >
                  {foodLabel}
                </a>
              ) : (
                foodLabel
              )}{' '}
              · {ageLabel}
            </p>
          </div>
          <div className="shrink-0 pt-0.5">{statusBadge}</div>
        </div>

        {/* High-signal contextual callouts (events & food trucks) */}
        {(primaryOverlaps.length > 0 || foodTrucksToday.length > 0) && (
          <div className="space-y-1.5">
            {primaryOverlaps.map((ev, idx) => (
              <div
                key={`${ev.title}-${ev.start}-${idx}`}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs ${eventRowClasses(ev.impact)}`}
              >
                <span className="flex min-w-0 items-center gap-1.5 font-medium">
                  {ev.impact === 'mtg_event' && <Sparkles className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">{ev.title}</span>
                </span>
                <span className="shrink-0 text-[11px] opacity-80">{formatEventTime(ev)}</span>
              </div>
            ))}

            {foodTrucksToday.map((truck, idx) => {
              const resolved = resolveFoodTruckLink(truck.title, truck.url, venue.website);
              return (
                <a
                  key={`${truck.title}-${idx}`}
                  href={resolved.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={
                    resolved.cuisine
                      ? `${truck.title} — ${resolved.cuisine}`
                      : `Look up ${truck.title} menu`
                  }
                  className={`group flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs transition hover:border-orange-300 hover:bg-orange-50 ${eventRowClasses('food_truck')}`}
                >
                  <span className="flex min-w-0 items-center gap-1.5 font-medium">
                    <Truck className="h-3.5 w-3.5 shrink-0 text-orange-700" />
                    <span className="truncate underline decoration-orange-300 underline-offset-2 group-hover:decoration-orange-700">
                      {truck.title}
                    </span>
                    {resolved.cuisine && (
                      <span className="hidden truncate font-normal text-orange-900/75 sm:inline">
                        · {resolved.cuisine}
                      </span>
                    )}
                    <ExternalLink className="h-3 w-3 shrink-0 opacity-55 group-hover:opacity-90" />
                  </span>
                  <span className="shrink-0 text-[11px] opacity-75">{formatEventTime(truck)}</span>
                </a>
              );
            })}
          </div>
        )}

        {/* Quiet confidence cue */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500">
          {liveFeedVerified ? (
            <span className="inline-flex items-center gap-1 text-emerald-800/90">
              <Radio className="h-3 w-3" />
              Live calendar synced
            </span>
          ) : bucket === 'check' && hoursStatus === 'open_full' && primaryOverlaps.length === 0 ? (
            <span className="text-amber-800/90">No live feed — quick calendar check recommended</span>
          ) : (
            <span>
              {DAY_LABELS[selectedDayKey]}:{' '}
              {dayHours
                ? `${formatTime12Hour(dayHours.open)} – ${formatTime12Hour(dayHours.close)}`
                : 'Closed'}
            </span>
          )}
          <span className="capitalize text-stone-400">
            {venue.mtgProfile.lighting} · {venue.mtgProfile.noise}
          </span>
        </div>
      </div>

      {/* Quiet link footer */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <a
            href={venue.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-stone-600 transition hover:text-stone-950"
          >
            <MapPin className="h-3.5 w-3.5 text-stone-400" />
            Directions
          </a>
          {venue.calendarUrl && (
            <a
              href={venue.calendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1 font-medium transition ${
                bucket === 'check'
                  ? 'text-amber-800 hover:text-amber-950'
                  : 'text-stone-600 hover:text-stone-950'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5 opacity-70" />
              Calendar
              <ExternalLink className="h-3 w-3 opacity-60" />
            </a>
          )}
          {venue.reservations?.available && (
            <a
              href={venue.reservations.url}
              target="_blank"
              rel="noopener noreferrer"
              title={venue.reservations.note ?? venue.reservations.label}
              className="inline-flex items-center gap-1 font-medium text-teal-800 transition hover:text-teal-950"
            >
              <CalendarCheck className="h-3.5 w-3.5" />
              Reserve
              <ExternalLink className="h-3 w-3 opacity-60" />
            </a>
          )}
          {venue.menuUrl && (
            <a
              href={venue.menuUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-stone-600 transition hover:text-stone-950"
            >
              <Utensils className="h-3.5 w-3.5 text-stone-400" />
              Menu
              <ExternalLink className="h-3 w-3 opacity-60" />
            </a>
          )}
          {venue.foodTruckUrl && (
            <a
              href={venue.foodTruckUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-stone-600 transition hover:text-stone-950"
            >
              <Truck className="h-3.5 w-3.5 text-stone-400" />
              Trucks
            </a>
          )}
        </div>

        <div className="flex items-center gap-3">
          {onInspectVenue && (
            <button
              type="button"
              onClick={() => onInspectVenue(venue.id)}
              className="font-medium text-emerald-800 transition hover:text-emerald-950"
            >
              Best nights →
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-0.5 font-medium text-stone-500 transition hover:text-stone-900"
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
      </div>

      {/* Expandable drawer */}
      {expanded && (
        <div className="mt-3 space-y-3 border-t border-stone-100 pt-3.5 text-xs text-stone-600">
          {venue.reservations?.available && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-teal-50/70 px-3 py-2 text-teal-950">
              <div>
                <span className="font-semibold">Reservations ({venue.reservations.label}):</span>{' '}
                {venue.reservations.note ?? 'Advance booking available online.'}
              </div>
              <a
                href={venue.reservations.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 font-semibold text-teal-900 underline hover:text-teal-950"
              >
                Book online ↗
              </a>
            </div>
          )}

          {venue.community?.highlight && (
            <p className="rounded-xl bg-amber-50/70 px-3 py-2 text-amber-950">
              <span className="font-semibold">Community note:</span> {venue.community.highlight}
              {venue.community.source && (
                <span className="ml-1 text-amber-800/75">({venue.community.source})</span>
              )}
            </p>
          )}

          <div>
            <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
              Commander Table Notes
            </h4>
            <p className="leading-relaxed text-stone-700">{venue.mtgProfile.commanderNotes}</p>
            {venue.mtgProfile.costNote && (
              <p className="mt-1 text-stone-500">{venue.mtgProfile.costNote}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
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
                        isSelected ? 'bg-emerald-50 font-semibold text-emerald-900' : 'text-stone-500'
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

            <div className="space-y-2.5">
              {allEventsOnDate.length > 0 && (
                <div>
                  <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                    Scheduled on {selectedDate}
                  </h4>
                  <ul className="space-y-1 text-[11px]">
                    {allEventsOnDate.map((ev, i) => (
                      <li key={`${ev.title}-${i}`} className="text-stone-700">
                        <span className="font-medium">{ev.title}</span>{' '}
                        <span className="text-stone-400">({formatEventTime(ev)})</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {venue.recurringEvents.length > 0 && (
                <div>
                  <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-stone-400">
                    Recurring Schedule
                  </h4>
                  <ul className="space-y-1 text-[11px] text-stone-500">
                    {venue.recurringEvents.map((rec, i) => (
                      <li key={`${rec.title}-${i}`}>
                        <span className="font-medium text-stone-700">{rec.title}</span> ·{' '}
                        {formatRecurringDay(rec.day, rec.weeksOfMonth)}{' '}
                        {formatTime12Hour(rec.start)}–{formatTime12Hour(rec.end)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-stone-400">
            <span>
              {venue.address} · Verified {venue.lastVerified}
            </span>
            <div className="flex items-center gap-3">
              <a
                href={venue.website}
                target="_blank"
                rel="noopener noreferrer"
                className="text-stone-500 hover:text-stone-900 hover:underline"
              >
                Website ↗
              </a>
              <a
                href={getReportUpdateUrl(venue)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-stone-500 hover:text-amber-800 hover:underline"
              >
                <Flag className="h-3 w-3" />
                Report update
              </a>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
