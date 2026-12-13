import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { AvailabilityBucket, VenueEvaluation } from '../lib/availability';
import { VenueCard } from './VenueCard';

interface VenueSectionProps {
  bucket: AvailabilityBucket;
  evaluations: VenueEvaluation[];
  selectedDate: string;
  defaultCollapsed?: boolean;
  onInspectVenue?: (venueId: string) => void;
}

const SECTION_META: Record<
  AvailabilityBucket,
  {
    title: string;
    subtitle: string;
    dotClass: string;
    countClass: string;
  }
> = {
  clear: {
    title: 'Clear to Play',
    subtitle: 'No known event conflicts (spots closing slightly early are clearly flagged).',
    dotClass: 'bg-emerald-600',
    countClass: 'bg-emerald-100 text-emerald-900',
  },
  check: {
    title: 'Check Calendar',
    subtitle: 'No live event feed or a busy event overlaps — quick calendar check recommended.',
    dotClass: 'bg-amber-500',
    countClass: 'bg-amber-100 text-amber-900',
  },
  conflict: {
    title: 'Conflict or Closed',
    subtitle: 'Closed during your window, closes too early, or has a conflicting event.',
    dotClass: 'bg-rose-500',
    countClass: 'bg-stone-200 text-stone-700',
  },
};

export function VenueSection({
  bucket,
  evaluations,
  selectedDate,
  defaultCollapsed = false,
  onInspectVenue,
}: VenueSectionProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const meta = SECTION_META[bucket];

  if (evaluations.length === 0) return null;

  // Compact summary breakdown for collapsed Conflict or Closed bar
  const eventConflictCount = evaluations.filter(
    (e) => e.hoursStatus !== 'closed' && e.hoursStatus !== 'closes_too_early'
  ).length;
  const hoursIssueCount = evaluations.length - eventConflictCount;
  const compactBreakdown = [
    eventConflictCount > 0
      ? `${eventConflictCount} event ${eventConflictCount === 1 ? 'conflict' : 'conflicts'}`
      : null,
    hoursIssueCount > 0 ? `${hoursIssueCount} closed or early close` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  if (bucket === 'conflict' && collapsed) {
    return (
      <section aria-labelledby={`section-${bucket}`}>
        <button
          type="button"
          aria-expanded={false}
          onClick={() => setCollapsed(false)}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-stone-200/90 bg-white/80 px-4 py-3 text-left transition hover:border-stone-300 hover:bg-white"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <ChevronRight className="h-4 w-4 text-stone-400" />
            <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
            <h2 id={`section-${bucket}`} className="text-sm font-semibold text-stone-800">
              {meta.title}
            </h2>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${meta.countClass}`}>
              {evaluations.length}
            </span>
            {compactBreakdown && (
              <span className="text-xs text-stone-500">— {compactBreakdown}</span>
            )}
          </div>
          <span className="shrink-0 text-xs font-medium text-stone-500">Show</span>
        </button>
      </section>
    );
  }

  return (
    <section aria-labelledby={`section-${bucket}`} className="space-y-3.5">
      <button
        type="button"
        aria-expanded={!collapsed}
        onClick={() => setCollapsed((c) => !c)}
        className="group flex w-full items-baseline justify-between gap-2 text-left"
      >
        <div className="flex items-center gap-2.5">
          {collapsed ? (
            <ChevronRight className="h-4 w-4 text-stone-400 group-hover:text-stone-700" />
          ) : (
            <ChevronDown className="h-4 w-4 text-stone-400 group-hover:text-stone-700" />
          )}
          <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
          <h2 id={`section-${bucket}`} className="text-base font-bold tracking-tight text-stone-900">
            {meta.title}
          </h2>
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${meta.countClass}`}>
            {evaluations.length}
          </span>
          <span className="hidden text-xs text-stone-500 sm:inline">{meta.subtitle}</span>
        </div>
        {bucket === 'conflict' && (
          <span className="text-xs font-medium text-stone-500 group-hover:text-stone-800">
            Hide
          </span>
        )}
      </button>

      {!collapsed && (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {evaluations.map((ev) => (
            <VenueCard
              key={ev.venue.id}
              evaluation={ev}
              selectedDate={selectedDate}
              onInspectVenue={onInspectVenue}
            />
          ))}
        </div>
      )}
    </section>
  );
}
