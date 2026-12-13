export interface FoodTruckDirectoryEntry {
  pattern: RegExp;
  url: string;
  cuisine: string;
}

/**
 * Curated Northern Colorado / Fort Collins food truck websites & menus.
 * Matched flexibly against synced feed titles (which vary slightly across breweries).
 */
const NOCO_FOOD_TRUCKS: FoodTruckDirectoryEntry[] = [
  {
    pattern: /\bla\s*piadina\b/i,
    url: 'https://www.lapiadinafoco.com/',
    cuisine: 'Italian flatbread sandwiches',
  },
  {
    pattern: /\bpostcard\s*pizza\b/i,
    url: 'https://postcard.pizza/',
    cuisine: 'Detroit-style pizza',
  },
  {
    pattern: /\bscrooge\s*maki\b/i,
    url: 'https://www.facebook.com/ScroogeMaki',
    cuisine: 'Sushi, ramen & poke',
  },
  {
    pattern: /\bdouble\s*wide\s*burgers?\b/i,
    url: 'https://www.facebook.com/doublewideburgers',
    cuisine: 'Burgers & fries',
  },
  {
    pattern: /\blas\s*catrina/i,
    url: 'https://lascatrinasfoodtruck.com/',
    cuisine: 'Guadalajara tacos & Mexican',
  },
  {
    pattern: /\bshell\s*on\s*wheels\b/i,
    url: 'https://shellonwheelsfoodtruck.com/',
    cuisine: 'Maryland crab cakes & seafood',
  },
  {
    pattern: /\bgeorgia\s*boys\b/i,
    url: 'https://www.georgiaboys.com/menus/',
    cuisine: 'Smoked BBQ & sides',
  },
  {
    pattern: /\bcousins?\s*maine\s*lobster\b/i,
    url: 'https://www.cousinsmainelobster.com/menu',
    cuisine: 'Maine lobster rolls & bisque',
  },
  {
    pattern: /\bdero'?s?\s*african/i,
    url: 'https://www.instagram.com/derosfood/',
    cuisine: 'West African cuisine',
  },
  {
    pattern: /\bhuka\s*sushi\b/i,
    url: 'https://www.facebook.com/HuKaSushiAsianStreetFood',
    cuisine: 'Sushi & Asian street food',
  },
  {
    pattern: /\bschnitzel\s*wagon\b/i,
    url: 'https://www.facebook.com/profile.php?id=61564373147189',
    cuisine: 'German schnitzel & sides',
  },
  {
    pattern: /\bsaucers\s*pizza\b/i,
    url: 'https://www.facebook.com/SaucersPizza',
    cuisine: 'Artisan pizza',
  },
  {
    pattern: /\b(?:tacos?\s*)?el\s*torito\s*loko\b/i,
    url: 'https://www.facebook.com/profile.php?id=100089229438168',
    cuisine: 'Street tacos & Mexican',
  },
  {
    pattern: /\b(?:the\s*)?red\s*cat\b/i,
    url: 'https://www.instagram.com/theredcatfoco/',
    cuisine: 'FoCo street food',
  },
  {
    pattern: /\bpig\s*pickin/i,
    url: 'https://www.instagram.com/pigpickin_bbq/',
    cuisine: 'Smoked BBQ',
  },
  {
    pattern: /\bscratch\s*quisine\b/i,
    url: 'https://www.facebook.com/scratch.quisine',
    cuisine: 'Scratch mobile kitchen',
  },
  {
    pattern: /\bmi\s*colombia\b/i,
    url: 'https://www.instagram.com/micolombiacoffee/',
    cuisine: 'Colombian food & coffee',
  },
  {
    pattern: /\bjimbeaux/i,
    url: 'https://roaminghunger.com/jimbeauxs-cajun-cuisine/',
    cuisine: 'Cajun & Creole cuisine',
  },
  {
    pattern: /\burban\s*hotdog/i,
    url: 'https://www.urbanhotdogcollective.com/',
    cuisine: 'Gourmet hot dogs',
  },
];

export interface ResolvedFoodTruckLink {
  url: string;
  cuisine?: string;
  isSearchFallback: boolean;
}

function cleanTruckSearchName(title: string): string {
  return title
    .replace(/\([^)]*\)/g, '')
    .replace(/\bfood\s*truck\b/gi, '')
    .replace(/\bpop[- ]?up\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveFoodTruckLink(
  title: string,
  eventUrl?: string,
  venueWebsite?: string
): ResolvedFoodTruckLink {
  for (const entry of NOCO_FOOD_TRUCKS) {
    if (entry.pattern.test(title)) {
      return {
        url: entry.url,
        cuisine: entry.cuisine,
        isSearchFallback: false,
      };
    }
  }

  // If the feed supplied a direct external truck URL (not just the venue's own website), use it
  if (eventUrl && /^https?:\/\//i.test(eventUrl)) {
    try {
      const evHost = new URL(eventUrl).hostname.replace(/^www\./, '');
      const venueHost = venueWebsite
        ? new URL(venueWebsite).hostname.replace(/^www\./, '')
        : '';
      if (evHost && evHost !== venueHost) {
        return { url: eventUrl, isSearchFallback: false };
      }
    } catch {
      // Fall through to search fallback
    }
  }

  const queryName = cleanTruckSearchName(title) || title;
  const searchQuery = `${queryName} Fort Collins food truck menu`;
  return {
    url: `https://www.google.com/search?q=${encodeURIComponent(searchQuery)}`,
    isSearchFallback: true,
  };
}
