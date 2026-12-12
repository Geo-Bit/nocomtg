import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { AvailabilityBucket, VenueEvaluation } from '../lib/availability';
import { VenueCard } from './VenueCard';

interface VenueSectionProps {
  bucket: AvailabilityBucket;
  evaluations: VenueEvaluation[];
  selectedDate: string;
  defaultCollapsed?: boolean;
}

const SECTION_META: Record<
  AvailabilityBucket,
  {
    title: string;
    subtitle: string;
    badgeClass: string;
    icon: typeof CheckCircle2;
    iconClass: string;
  }
> = {
  clear: {
    title: 'Clear to Play',
    subtitle: 'Open for your full window with no known event conflicts.',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    icon: CheckCircle2,
    iconClass: 'text-emerald-400',
  },
  check: {
    title: 'Check Calendar',
    subtitle:
      'Open (or closes slightly early) with no known conflict — glance at their live calendar before heading out.',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    icon: AlertTriangle,
    iconClass: 'text-amber-400',
  },
  conflict: {
    title: 'Conflict or Closed',
    subtitle: 'Closed during your window, closes too early, or has a conflicting event.',
    badgeClass: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
    icon: XCircle,
    iconClass: 'text-rose-400',
  },
};

export function VenueSection({
  bucket,
  evaluations,
  selectedDate,
  defaultCollapsed = false,
}: VenueSectionProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const meta = SECTION_META[bucket];
  const Icon = meta.icon;

  if (evaluations.length === 0) return null;

  return (
    <section aria-labelledby={`section-${bucket}`} className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="group flex items-start gap-2.5 text-left"
        >
          <span className="mt-0.5 text-slate-500 group-hover:text-slate-300">
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
          <div>
            <div className="flex items-center gap-2">
              <Icon className={`h-4 w-4 ${meta.iconClass}`} />
              <h2 id={`section-${bucket}`} className="text-base font-bold text-white">
                {meta.title}
              </h2>
              <span
                className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
              >
                {evaluations.length}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">{meta.subtitle}</p>
          </div>
        </button>
      </div>

      {!collapsed && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {evaluations.map((ev) => (
            <VenueCard key={ev.venue.id} evaluation={ev} selectedDate={selectedDate} />
          ))}
        </div>
      )}
    </section>
  );
}
