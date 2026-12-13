import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { AvailabilityBucket, VenueEvaluation } from '../lib/availability';
import { VenueCard } from './VenueCard';

interface VenueSectionProps {
  bucket: AvailabilityBucket;
  evaluations: VenueEvaluation[];
  selectedDate: string;
  reqStart: string;
  reqEnd: string;
  savedIds: Set<string>;
  defaultCollapsed?: boolean;
  onToggleSave: (venueId: string) => void;
  onOpenDrawer: (evaluation: VenueEvaluation) => void;
  onInspectVenue: (venueId: string) => void;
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
    subtitle: 'Open for your full window with no known conflicts.',
    dotClass: 'bg-[var(--pine)]',
    countClass: 'text-[var(--pine)]',
  },
  check: {
    title: 'Check Calendar',
    subtitle: 'Open (or closes slightly early) — quick check recommended.',
    dotClass: 'bg-[var(--copper)]',
    countClass: 'text-[var(--copper)]',
  },
  conflict: {
    title: 'Conflict or Closed',
    subtitle: 'Closed during your window, closes too early, or has a conflicting event.',
    dotClass: 'bg-[var(--rust)]',
    countClass: 'text-[var(--rust)]',
  },
};

export function VenueSection({
  bucket,
  evaluations,
  selectedDate,
  reqStart,
  reqEnd,
  savedIds,
  defaultCollapsed = false,
  onToggleSave,
  onOpenDrawer,
  onInspectVenue,
}: VenueSectionProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const meta = SECTION_META[bucket];

  if (evaluations.length === 0) return null;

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
          className="flex w-full items-center justify-between gap-3 rounded-md border border-[var(--rule)] bg-[var(--sheet)]/80 px-4 py-3 text-left transition hover:border-[var(--rule-strong)] hover:bg-[var(--sheet)]"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <ChevronRight className="h-4 w-4 text-[var(--ink-muted)]" />
            <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
            <h2
              id={`section-${bucket}`}
              className="font-display text-base font-semibold text-[var(--ink)]"
            >
              {meta.title}
            </h2>
            <span className={`font-mono-tabular text-xs font-semibold ${meta.countClass}`}>
              ({evaluations.length})
            </span>
            {compactBreakdown && (
              <span className="text-xs text-[var(--ink-muted)]">— {compactBreakdown}</span>
            )}
          </div>
          <span className="shrink-0 font-mono-tabular text-xs font-medium text-[var(--ink-secondary)]">
            SHOW
          </span>
        </button>
      </section>
    );
  }

  return (
    <section aria-labelledby={`section-${bucket}`} className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((c) => !c)}
          className="group flex items-baseline gap-2.5 text-left"
        >
          <span className="self-center text-[var(--ink-muted)] group-hover:text-[var(--ink)]">
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </span>
          <span className={`self-center h-2 w-2 rounded-full ${meta.dotClass}`} />
          <h2
            id={`section-${bucket}`}
            className="font-display text-xl font-semibold tracking-tight text-[var(--ink)]"
          >
            {meta.title}
          </h2>
          <span className={`font-mono-tabular text-xs font-semibold ${meta.countClass}`}>
            {String(evaluations.length).padStart(2, '0')}
          </span>
          <span className="hidden text-xs text-[var(--ink-muted)] sm:inline">
            — {meta.subtitle}
          </span>
        </button>

        {/* Quiet timeline legend on the primary Clear section */}
        {bucket === 'clear' && !collapsed && (
          <div className="hidden items-center gap-3 font-mono-tabular text-[10px] text-[var(--ink-muted)] lg:flex">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-3 rounded-[1px] bg-[var(--pine)]/25" />
              Open
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-3 rounded-[1px] border-x border-[var(--ink)] bg-[var(--ink)]/10" />
              Your window
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-[1px] bg-[var(--plum)]" />
              MTG
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-1.5 w-2.5 rounded-[1px] bg-[#D98A3C]/80" />
              Truck
            </span>
          </div>
        )}

        {bucket === 'conflict' && !collapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="font-mono-tabular text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            HIDE
          </button>
        )}
      </div>

      {!collapsed && (
        <div className="overflow-hidden rounded-md border border-[var(--rule)] divide-y divide-[var(--rule)]">
          {evaluations.map((ev) => (
            <VenueCard
              key={ev.venue.id}
              evaluation={ev}
              selectedDate={selectedDate}
              reqStart={reqStart}
              reqEnd={reqEnd}
              isSaved={savedIds.has(ev.venue.id)}
              onToggleSave={onToggleSave}
              onOpenDrawer={onOpenDrawer}
              onInspectVenue={onInspectVenue}
            />
          ))}
        </div>
      )}
    </section>
  );
}
