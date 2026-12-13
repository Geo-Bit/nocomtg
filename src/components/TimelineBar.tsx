import type { EvaluatedEvent } from '../lib/availability';
import type { DayHours } from '../lib/schema';
import { buildVenueTimeline, type TimelineSegment } from '../lib/timeline';

interface TimelineBarProps {
  dayHours: DayHours;
  events: EvaluatedEvent[];
  reqStart: string;
  reqEnd: string;
  compact?: boolean;
}

function segmentClass(kind: TimelineSegment['kind']): string {
  switch (kind) {
    case 'open':
      return 'bg-[var(--pine)]/20';
    case 'conflict':
      return 'bg-[var(--rust)]';
    case 'busy':
      return 'bg-[var(--copper)]/85';
    case 'mtg_event':
      return 'bg-[var(--plum)]';
    case 'food_truck':
      return 'bg-[#D98A3C]/70';
    case 'info':
      return 'bg-[var(--ink-muted)]/40';
  }
}

export function TimelineBar({
  dayHours,
  events,
  reqStart,
  reqEnd,
  compact = false,
}: TimelineBarProps) {
  const model = buildVenueTimeline(dayHours, events, reqStart, reqEnd);

  // Layer food trucks below conflicts/MTG so conflicts always stay visually prominent
  const orderedEvents = [...model.eventSegments].sort((a, b) => {
    const rank = (k: TimelineSegment['kind']) =>
      k === 'food_truck' ? 1 : k === 'busy' ? 2 : k === 'mtg_event' ? 3 : 4;
    return rank(a.kind) - rank(b.kind);
  });

  return (
    <div className="w-full select-none" aria-label="Venue evening timeline">
      {/* Track */}
      <div
        className={`relative w-full overflow-hidden rounded-[2px] border border-[var(--rule)] bg-[var(--paper-deep)]/65 ${
          compact ? 'h-2.5' : 'h-3.5'
        }`}
      >
        {/* Venue open hours fill */}
        {model.openSegment && (
          <div
            title={model.openSegment.label}
            className={`absolute inset-y-0 ${segmentClass('open')}`}
            style={{
              left: `${model.openSegment.leftPct}%`,
              width: `${model.openSegment.widthPct}%`,
            }}
          />
        )}

        {/* Events (food trucks, busy, MTG, conflicts) */}
        {orderedEvents.map((seg, i) => (
          <div
            key={`${seg.kind}-${i}`}
            title={seg.label}
            className={`absolute ${
              seg.kind === 'food_truck' ? 'bottom-0 h-1' : 'inset-y-0'
            } ${segmentClass(seg.kind)}`}
            style={{
              left: `${seg.leftPct}%`,
              width: `${seg.widthPct}%`,
            }}
          />
        ))}

        {/* Requested play-window architectural bracket */}
        <div
          title="Your chosen play window"
          className="pointer-events-none absolute inset-y-0 border-x-[1.5px] border-[var(--ink)] bg-[var(--ink)]/[0.04]"
          style={{
            left: `${model.requestLeftPct}%`,
            width: `${model.requestWidthPct}%`,
          }}
        />
      </div>

      {/* Monospace hour scale */}
      <div className="relative mt-1 h-3.5 font-mono-tabular text-[10px] leading-none text-[var(--ink-muted)]">
        {model.range.ticks.map((tick, i) => {
          const isFirst = i === 0;
          const isLast = i === model.range.ticks.length - 1;
          return (
            <span
              key={tick.minute}
              className="absolute top-0"
              style={{
                left: `${tick.pct}%`,
                transform: isFirst
                  ? 'translateX(0%)'
                  : isLast
                    ? 'translateX(-100%)'
                    : 'translateX(-50%)',
              }}
            >
              {tick.label}
            </span>
          );
        })}
      </div>
    </div>
  );
}
