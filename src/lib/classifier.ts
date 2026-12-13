import type { EventImpact } from './schema';

const FOOD_TRUCK_PATTERNS = [
  /\bfood\s*truck/i,
  /\bburgers?\b/i,
  /\bpizza\b/i,
  /\bsushi\b/i,
  /\btacos?\b/i,
  /\bpiadina\b/i,
  /\bmaki\b/i,
  /\bschnitzel\b/i,
  /\bbbq\b/i,
  /\btaqueria\b/i,
  /\bwagon\b/i,
  /\blobster\b/i,
  /\bmomos\b/i,
  /\bquisine\b/i,
  /\bafrican\s*food\b/i,
  /\bcatrina/i,
  /\bsouthern\s*soul\b/i,
  /\bantojitos\b/i,
  /\bdumpling/i,
  /\bnoodles?\b/i,
  /\bcrepes?\b/i,
];

const INFO_PATTERNS = [
  /\bhappy\s*hour\b/i,
  /\bbrewery\s*tour/i,
  /\btours?\b/i,
  /\bdouble[- ]punch\b/i,
  /\bwine\s*wednesdays?\b/i,
  /\bopen\s*gaming\b/i,
  /\bspecial\b/i,
  /\btapping\b/i,
  /\bsourdough\b/i,
];

const PARTIAL_SPACE_BUSY_PATTERNS = [
  /\bupstairs\s*closed\b/i,
  /\bpatio\s*closed\b/i,
  /\bback\s*room\s*closed\b/i,
  /\bprivate\s*room\b/i,
  /\bearly\s*close\b/i,
];

const LARGE_MTG_BUSY_PATTERNS = [
  /\bprerelease\b/i,
  /\bpre-release\b/i,
  /\brcq\b/i,
  /\bstore\s*championship\b/i,
  /\bregional\b/i,
  /\bqualifier\b/i,
  /\bsealed\s*(event|tournament|deck)\b/i,
];

const MTG_EVENT_PATTERNS = [
  /\bcommander\b/i,
  /\bedh\b/i,
  /\bfriday\s*night\s*magic\b/i,
  /\bfnm\b/i,
  /\bmagic\s*:\s*the\s*gathering\b/i,
  /\bmagic\s*(night|draft|casual|open|play)\b/i,
  /\bmtg\b/i,
  /\bpauper\b/i,
  /\bmodern\b/i,
  /\bpioneer\b/i,
  /\bcube\s*draft\b/i,
  /\btwo[- ]headed\s*giant\b/i,
  /\bopen\s*game\s*nights?\b/i,
];

const CONFLICT_PATTERNS = [
  /\btrivia\b/i,
  /\bbingo\b/i,
  /\blive\s*music\b/i,
  /\bmusic\b/i,
  /\bconcert\b/i,
  /\bband\b/i,
  /\bbluegrass\b/i,
  /\bjam\b/i,
  /\bopen\s*mic\b/i,
  /\bkaraoke\b/i,
  /\bcomedy\b/i,
  /\bprivate\s*(event|party|rental|booking)\b/i,
  /\bclosed\b/i,
  /\bpaint(ing)?\b/i,
  /\beuchre\b/i,
  /\btournament\b/i,
  /\bwarhammer\b/i,
  /\b40k\b/i,
  /\byu-?gi-?oh\b/i,
  /\bpok[eé]mon\b/i,
  /\blorcana\b/i,
  /\bone\s*piece\b/i,
  /\bflesh\s*and\s*blood\b/i,
  /\bd&d\b/i,
  /\bdungeons\s*(&|and)\s*dragons\b/i,
  /\brun\s*club\b/i,
  /\byoga\b/i,
  /\bquiz\b/i,
  /\bpinball\s*(league|tournament)\b/i,
];

const BUSY_PATTERNS = [
  /\bmarket\b/i,
  /\bpop[- ]?up\b/i,
  /\bmahjong\b/i,
  /\bcraft\b/i,
  /\bsanta\b/i,
  /\bfundraiser\b/i,
  /\banniversary\b/i,
  /\bparty\b/i,
  /\bopen\s*house\b/i,
  /\bmeet\s*(&|and)\s*greet\b/i,
  /\brpg\b/i,
  /\bboard\s*game\b/i,
  /\bclass\b/i,
];

export function classifyEventImpact(
  title: string,
  description = '',
  categories: string[] = []
): EventImpact {
  const categoryText = categories.join(' ');
  const combined = `${title} ${categoryText} ${description}`.trim();

  // Full venue closures always win, even when posted inside a Food Trucks calendar/category
  if (/\bclosed\b/i.test(title) && !PARTIAL_SPACE_BUSY_PATTERNS.some((re) => re.test(title))) {
    return 'conflict';
  }
  if (/\bno\s+food\s*truck\b/i.test(title)) {
    return 'info';
  }

  // Explicit category wins cleanly for WordPress / ICS feeds (e.g. Maxline Food Trucks vs Live Music)
  if (/\bfood\s*trucks?\b/i.test(categoryText)) {
    return 'food_truck';
  }
  if (/\blive\s*music\b/i.test(categoryText)) {
    return 'conflict';
  }

  // Check MTG events before generic conflict terms like "tournament" or "draft"
  if (LARGE_MTG_BUSY_PATTERNS.some((re) => re.test(title) || re.test(categoryText))) {
    return 'busy';
  }
  if (MTG_EVENT_PATTERNS.some((re) => re.test(title) || re.test(categoryText))) {
    return 'mtg_event';
  }

  // Partial-room closures (e.g. "Upstairs Closed 1:30-4pm") are heads-up, not full-venue conflicts
  if (PARTIAL_SPACE_BUSY_PATTERNS.some((re) => re.test(title))) {
    return 'busy';
  }

  // High-impact conflicts (trivia, live music, non-MTG tournaments, private rentals)
  if (CONFLICT_PATTERNS.some((re) => re.test(title) || re.test(categoryText))) {
    return 'conflict';
  }

  // Dedicated food truck matches
  if (FOOD_TRUCK_PATTERNS.some((re) => re.test(title))) {
    return 'food_truck';
  }

  // Soft perks (happy hour, specials, tours)
  if (INFO_PATTERNS.some((re) => re.test(title))) {
    return 'info';
  }

  if (BUSY_PATTERNS.some((re) => re.test(combined))) {
    return 'busy';
  }

  // Check description for secondary conflict cues (e.g. "Indoors" live acoustic set)
  if (/\b(live\s*music|trivia|private\s*event|closed\s*for)\b/i.test(description)) {
    return 'conflict';
  }

  return 'busy';
}
