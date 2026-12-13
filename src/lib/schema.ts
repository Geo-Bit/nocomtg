import { z } from 'zod';

export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type DayKey = (typeof DAY_KEYS)[number];

export const DAY_LABELS: Record<DayKey, string> = {
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
  sat: 'Sat',
  sun: 'Sun',
};

export const TimeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/, 'Time must be HH:MM (00:00–24:00)');

export const DayHoursSchema = z
  .object({
    open: TimeStringSchema,
    close: TimeStringSchema,
  })
  .nullable();
export type DayHours = z.infer<typeof DayHoursSchema>;

export const VenueCategorySchema = z.enum(['lgs', 'brewery', 'cafe_bar']);
export type VenueCategory = z.infer<typeof VenueCategorySchema>;

export const EventImpactSchema = z.enum([
  'conflict',
  'busy',
  'mtg_event',
  'food_truck',
  'info',
]);
export type EventImpact = z.infer<typeof EventImpactSchema>;

export const EventConfidenceSchema = z.enum([
  'live_feed',
  'low_event_venue',
  'check_calendar',
]);
export type EventConfidence = z.infer<typeof EventConfidenceSchema>;

export const RecurringEventSchema = z.object({
  title: z.string().min(1),
  day: z.enum(DAY_KEYS),
  weeksOfMonth: z.array(z.number().int().min(1).max(5)).min(1).optional(),
  start: TimeStringSchema,
  end: TimeStringSchema,
  impact: EventImpactSchema,
  notes: z.string().optional(),
});
export type RecurringEvent = z.infer<typeof RecurringEventSchema>;

export const EventFeedSchema = z
  .object({
    type: z.enum([
      'ics',
      'tribe_events',
      'squarespace',
      'json_ld',
      'spothopper',
      'new_belgium',
      'eventbrite',
      'mec_rss',
      'stodgy_html',
      'html_food_trucks',
      'rss',
      'none',
    ]),
    url: z.string().url().optional(),
    locationFilter: z.string().optional(),
    titleExclude: z.string().optional(),
  })
  .refine((feed) => feed.type === 'none' || Boolean(feed.url), {
    message: 'Feed URL is required when eventFeed.type is not "none"',
  });
export type EventFeed = z.infer<typeof EventFeedSchema>;

export const CommunityProfileSchema = z.object({
  tier: z.enum(['local_favorite', 'hidden_gem', 'standard']).default('standard'),
  highlight: z.string().optional(),
  source: z.string().optional(),
});
export type CommunityProfile = z.infer<typeof CommunityProfileSchema>;

export const ReservationsSchema = z.object({
  available: z.literal(true),
  url: z.string().url(),
  label: z.string().min(1),
  note: z.string().optional(),
});
export type ReservationsInfo = z.infer<typeof ReservationsSchema>;

export const MtgProfileSchema = z.object({
  tableSize: z.enum(['spacious', 'medium', 'tight']),
  lighting: z.enum(['bright', 'moderate', 'dim']),
  noise: z.enum(['quiet', 'moderate', 'lively']),
  allAges: z.boolean(),
  food: z.enum(['full_kitchen', 'food_trucks', 'snacks', 'byo_food', 'none']),
  drinks: z.enum(['beer_craft', 'full_bar', 'coffee_tea', 'non_alcoholic_only']),
  cost: z.enum(['free', 'purchase_expected', 'table_fee']),
  costNote: z.string().optional(),
  commanderNotes: z.string().min(1),
});
export type MtgProfile = z.infer<typeof MtgProfileSchema>;

export const HoursMapSchema = z.object({
  mon: DayHoursSchema,
  tue: DayHoursSchema,
  wed: DayHoursSchema,
  thu: DayHoursSchema,
  fri: DayHoursSchema,
  sat: DayHoursSchema,
  sun: DayHoursSchema,
});
export type HoursMap = z.infer<typeof HoursMapSchema>;

export const VenueSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'id must be kebab-case'),
  name: z.string().min(1),
  city: z.string().min(1),
  neighborhood: z.string().min(1),
  category: VenueCategorySchema,
  address: z.string().min(1),
  mapsUrl: z.string().url(),
  website: z.string().url(),
  calendarUrl: z.string().url().optional(),
  foodTruckUrl: z.string().url().optional(),
  menuUrl: z.string().url().optional(),
  hours: HoursMapSchema,
  mtgProfile: MtgProfileSchema,
  reservations: ReservationsSchema.optional(),
  community: CommunityProfileSchema.optional(),
  eventConfidence: EventConfidenceSchema,
  recurringEvents: z.array(RecurringEventSchema).default([]),
  eventFeed: EventFeedSchema.default({ type: 'none' }),
  foodTruckFeed: EventFeedSchema.optional(),
  lastVerified: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'lastVerified must be YYYY-MM-DD'),
});
export type Venue = z.infer<typeof VenueSchema>;

export const SyncedEventSchema = z.object({
  venueId: z.string().min(1),
  title: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  start: TimeStringSchema,
  end: TimeStringSchema,
  allDay: z.boolean().default(false),
  impact: EventImpactSchema,
  source: z.literal('feed'),
  url: z.string().optional(),
  description: z.string().optional(),
});
export type SyncedEvent = z.infer<typeof SyncedEventSchema>;

export const FeedSyncEntrySchema = z.object({
  status: z.enum(['ok', 'error', 'none']),
  eventCount: z.number().int().min(0),
  error: z.string().optional(),
});
export type FeedSyncEntry = z.infer<typeof FeedSyncEntrySchema>;

export const SyncMetaSchema = z.object({
  syncedAt: z.string(),
  windowStart: z.string(),
  windowEnd: z.string(),
  feeds: z.record(z.string(), FeedSyncEntrySchema),
});
export type SyncMeta = z.infer<typeof SyncMetaSchema>;
