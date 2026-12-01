import type { ShopProduct } from '../types/firsty';

export interface TravelPlanRecommendation {
  query: string;
  bestMatch: ShopProduct;
  alternatives: ShopProduct[];
  matchedPlaces: string[];
  matchedRegions: string[];
  detectedDays: number | null;
  reason: string;
}

interface PlaceEntry {
  region: string;
  label: string;
  keywords: string[];
  subHint?: string;
}

const PLACE_DICTIONARY: PlaceEntry[] = [
  // Global / multi-destination keywords
  {
    region: 'Global',
    label: 'Global',
    keywords: [
      'global',
      'world',
      'worldwide',
      'weltweit',
      'world trip',
      'weltreise',
      'multi country',
      'multi-country',
      'international',
      'everywhere',
      'all countries',
      'cruise',
      'kreuzfahrt',
      'layover',
      'transit',
    ],
  },

  // Europe
  {
    region: 'Europe',
    label: 'Europe',
    keywords: [
      'europe',
      'europa',
      'eu',
      'schengen',
      'balkans',
      'scandinavia',
      'skandinavien',
      'uk',
      'united kingdom',
      'britain',
      'england',
      'scotland',
      'london',
      'manchester',
      'edinburgh',
      'ireland',
      'irland',
      'dublin',
      'switzerland',
      'schweiz',
      'suisse',
      'zurich',
      'zürich',
      'geneva',
      'genf',
      'basel',
      'bern',
      'lucerne',
      'luzern',
      'zermatt',
      'germany',
      'deutschland',
      'berlin',
      'munich',
      'münchen',
      'frankfurt',
      'hamburg',
      'cologne',
      'köln',
      'dusseldorf',
      'stuttgart',
      'austria',
      'österreich',
      'oesterreich',
      'vienna',
      'wien',
      'salzburg',
      'innsbruck',
      'france',
      'frankreich',
      'paris',
      'nice',
      'nizza',
      'lyon',
      'marseille',
      'bordeaux',
      'italy',
      'italien',
      'rome',
      'rom',
      'milan',
      'mailand',
      'venice',
      'venedig',
      'florence',
      'florenz',
      'naples',
      'sicily',
      'sizilien',
      'sardinia',
      'spain',
      'spanien',
      'madrid',
      'barcelona',
      'mallorca',
      'majorca',
      'ibiza',
      'tenerife',
      'teneriffa',
      'canaries',
      'seville',
      'valencia',
      'malaga',
      'portugal',
      'lisbon',
      'lissabon',
      'porto',
      'algarve',
      'madeira',
      'netherlands',
      'niederlande',
      'holland',
      'amsterdam',
      'rotterdam',
      'belgium',
      'belgien',
      'brussels',
      'brüssel',
      'antwerp',
      'luxembourg',
      'luxemburg',
      'denmark',
      'dänemark',
      'copenhagen',
      'kopenhagen',
      'sweden',
      'schweden',
      'stockholm',
      'gothenburg',
      'norway',
      'norwegen',
      'oslo',
      'bergen',
      'tromso',
      'finland',
      'finnland',
      'helsinki',
      'iceland',
      'island',
      'reykjavik',
      'greece',
      'griechenland',
      'athens',
      'athen',
      'santorini',
      'mykonos',
      'crete',
      'kreta',
      'rhodes',
      'croatia',
      'kroatien',
      'dubrovnik',
      'split',
      'zagreb',
      'poland',
      'polen',
      'warsaw',
      'warschau',
      'krakow',
      'krakau',
      'czech',
      'czechia',
      'tschechien',
      'prague',
      'prag',
      'hungary',
      'ungarn',
      'budapest',
      'romania',
      'rumänien',
      'bucharest',
      'bulgaria',
      'bulgarien',
      'sofia',
      'turkey',
      'türkei',
      'turkiye',
      'istanbul',
      'antalya',
      'cyprus',
      'zypern',
      'malta',
      'slovenia',
      'slowenien',
      'ljubljana',
      'slovakia',
      'bratislava',
      'estonia',
      'tallinn',
      'latvia',
      'riga',
      'lithuania',
      'vilnius',
    ],
  },

  // North America — USA specific
  {
    region: 'North America',
    label: 'United States',
    subHint: 'usa',
    keywords: [
      'usa',
      'u.s.',
      'u.s.a',
      'united states',
      'vereinigte staaten',
      'america',
      'amerika',
      'new york',
      'nyc',
      'manhattan',
      'brooklyn',
      'san francisco',
      'sf',
      'los angeles',
      'la',
      'miami',
      'las vegas',
      'vegas',
      'chicago',
      'seattle',
      'boston',
      'austin',
      'dallas',
      'houston',
      'denver',
      'atlanta',
      'washington dc',
      'orlando',
      'california',
      'kalifornien',
      'florida',
      'texas',
      'hawaii',
      'honolulu',
      'maui',
      'alaska',
      'san diego',
      'phoenix',
      'philadelphia',
    ],
  },
  // North America — Canada & Mexico & general
  {
    region: 'North America',
    label: 'North America',
    subHint: 'cross-border',
    keywords: [
      'north america',
      'nordamerika',
      'canada',
      'kanada',
      'toronto',
      'vancouver',
      'montreal',
      'calgary',
      'ottawa',
      'banff',
      'quebec',
      'mexico',
      'mexiko',
      'mexico city',
      'cancun',
      'cancún',
      'tulum',
      'playa del carmen',
      'cabo',
      'guadalajara',
    ],
  },

  // Asia-Pacific — Japan & Korea specific
  {
    region: 'Asia-Pacific',
    label: 'Japan & South Korea',
    subHint: 'japan-korea',
    keywords: [
      'japan',
      'tokyo',
      'tokio',
      'kyoto',
      'osaka',
      'sapporo',
      'fukuoka',
      'hiroshima',
      'okinawa',
      'nagoya',
      'korea',
      'south korea',
      'südkorea',
      'seoul',
      'busan',
      'jeju',
      'incheon',
    ],
  },
  // Asia-Pacific — Broader Asia
  {
    region: 'Asia-Pacific',
    label: 'Asia-Pacific',
    subHint: 'apac',
    keywords: [
      'asia',
      'asien',
      'asia-pacific',
      'apac',
      'southeast asia',
      'südostasien',
      'singapore',
      'singapur',
      'thailand',
      'bangkok',
      'phuket',
      'chiang mai',
      'koh samui',
      'krabi',
      'vietnam',
      'hanoi',
      'ho chi minh',
      'saigon',
      'da nang',
      'indonesia',
      'indonesien',
      'bali',
      'jakarta',
      'ubud',
      'malaysia',
      'kuala lumpur',
      'penang',
      'langkawi',
      'philippines',
      'philippinen',
      'manila',
      'cebu',
      'boracay',
      'taiwan',
      'taipei',
      'hong kong',
      'hongkong',
      'macau',
      'china',
      'beijing',
      'peking',
      'shanghai',
      'shenzhen',
      'guangzhou',
      'india',
      'indien',
      'delhi',
      'mumbai',
      'bangalore',
      'bengaluru',
      'goa',
      'sri lanka',
      'colombo',
      'maldives',
      'malediven',
      'cambodia',
      'kambodscha',
      'phnom penh',
      'siem reap',
      'laos',
      'nepal',
      'kathmandu',
    ],
  },

  // Latin America — Caribbean
  {
    region: 'Latin America',
    label: 'Caribbean & LatAm',
    subHint: 'caribbean',
    keywords: [
      'caribbean',
      'karibik',
      'bahamas',
      'nassau',
      'jamaica',
      'jamaika',
      'barbados',
      'aruba',
      'curacao',
      'dominican republic',
      'dominikanische republik',
      'punta cana',
      'puerto rico',
      'san juan',
      'costa rica',
      'san jose',
      'panama',
      'belize',
      'cuba',
      'kuba',
      'havana',
      'st lucia',
      'antigua',
      'cayman',
    ],
  },
  // Latin America — South & Central America
  {
    region: 'Latin America',
    label: 'Latin America',
    subHint: 'south-america',
    keywords: [
      'latin america',
      'lateinamerika',
      'south america',
      'südamerika',
      'central america',
      'brazil',
      'brasilien',
      'rio',
      'rio de janeiro',
      'sao paulo',
      'são paulo',
      'argentina',
      'argentinien',
      'buenos aires',
      'patagonia',
      'mendoza',
      'chile',
      'santiago',
      'colombia',
      'kolumbien',
      'bogota',
      'medellin',
      'cartagena',
      'peru',
      'lima',
      'cusco',
      'machu picchu',
      'ecuador',
      'quito',
      'galapagos',
      'uruguay',
      'montevideo',
      'bolivia',
      'paraguay',
      'guatemala',
    ],
  },

  // Middle East & Africa — Gulf / MENA
  {
    region: 'Middle East & Africa',
    label: 'Dubai, Gulf & MENA',
    subHint: 'gulf',
    keywords: [
      'middle east',
      'naher osten',
      'mena',
      'gulf',
      'uae',
      'united arab emirates',
      'emirates',
      'vae',
      'dubai',
      'abu dhabi',
      'sharjah',
      'qatar',
      'katar',
      'doha',
      'saudi',
      'saudi arabia',
      'saudi-arabien',
      'riyadh',
      'jeddah',
      'oman',
      'muscat',
      'bahrain',
      'kuwait',
      'jordan',
      'jordanien',
      'amman',
      'petra',
      'israel',
      'tel aviv',
      'jerusalem',
      'egypt',
      'ägypten',
      'cairo',
      'kairo',
      'hurghada',
      'sharm el sheikh',
    ],
  },
  // Middle East & Africa — Africa
  {
    region: 'Middle East & Africa',
    label: 'Africa',
    subHint: 'africa',
    keywords: [
      'africa',
      'afrika',
      'south africa',
      'südafrika',
      'cape town',
      'kapstadt',
      'johannesburg',
      'kruger',
      'kenya',
      'kenia',
      'nairobi',
      'mombasa',
      'morocco',
      'marokko',
      'marrakech',
      'marrakesch',
      'casablanca',
      'fez',
      'tanzania',
      'tansania',
      'zanzibar',
      'sansibar',
      'serengeti',
      'namibia',
      'windhoek',
      'mauritius',
      'seychelles',
      'seychellen',
      'tunisia',
      'tunesien',
      'nigeria',
      'lagos',
      'ghana',
      'accra',
      'ethiopia',
      'addis ababa',
      'rwanda',
      'kigali',
      'botswana',
    ],
  },

  // Oceania
  {
    region: 'Oceania',
    label: 'Australia & New Zealand',
    subHint: 'anz',
    keywords: [
      'oceania',
      'ozeanien',
      'australia',
      'australien',
      'sydney',
      'melbourne',
      'brisbane',
      'perth',
      'adelaide',
      'gold coast',
      'cairns',
      'tasmania',
      'new zealand',
      'neuseeland',
      'auckland',
      'queenstown',
      'wellington',
      'christchurch',
      'fiji',
      'fidschi',
      'tahiti',
      'bora bora',
    ],
  },
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsKeyword(normalizedText: string, keyword: string): boolean {
  const kw = keyword.toLowerCase();
  if (kw.includes(' ') || kw.includes('-') || kw.includes('.')) {
    return normalizedText.includes(kw);
  }
  // Word-boundary match so "la" doesn't match "thailand" or "eu" doesn't match "reunion"
  const pattern = new RegExp(`(^|[^a-z0-9äöüß])${escapeRegex(kw)}($|[^a-z0-9äöüß])`, 'i');
  return pattern.test(normalizedText);
}

function parseValidityDays(validityLabel: string): number {
  const lower = validityLabel.toLowerCase();
  const num = Number.parseInt(lower.replace(/[^0-9]/g, ''), 10);
  if (!Number.isFinite(num) || num <= 0) return 30;
  if (lower.includes('week') || lower.includes('woche')) return num * 7;
  if (lower.includes('month') || lower.includes('monat')) return num * 30;
  return num;
}

function parseDataGb(dataLabel: string): number {
  const lower = dataLabel.toLowerCase();
  if (lower.includes('unlimited') || lower.includes('unbegrenzt')) return 9999;
  const num = Number.parseFloat(lower.replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(num)) return 0;
  if (lower.includes('mb')) return num / 1024;
  return num;
}

function extractStayDays(text: string): number | null {
  const lower = text.toLowerCase();
  if (/\b(weekend|wochenende|layover|stopover|transit)\b/.test(lower)) return 3;

  const dayMatch = lower.match(/\b(\d{1,3})\s*(?:days?|d|tage|tag|tagen)\b/);
  if (dayMatch) {
    const n = Number.parseInt(dayMatch[1], 10);
    if (n > 0 && n <= 365) return n;
  }

  const weekMatch = lower.match(/\b(\d{1,2})\s*(?:weeks?|wks?|wochen|woche)\b/);
  if (weekMatch) {
    const n = Number.parseInt(weekMatch[1], 10);
    if (n > 0 && n <= 52) return n * 7;
  }

  const monthMatch = lower.match(/\b(\d{1,2})\s*(?:months?|monate|monat|monaten)\b/);
  if (monthMatch) {
    const n = Number.parseInt(monthMatch[1], 10);
    if (n > 0 && n <= 12) return n * 30;
  }

  if (/\b(a week|one week|eine woche)\b/.test(lower)) return 7;
  if (/\b(two weeks|zwei wochen|fortnight)\b/.test(lower)) return 14;
  if (/\b(a month|one month|ein monat|einen monat)\b/.test(lower)) return 30;

  return null;
}

function extractRequestedGb(text: string): { wantsUnlimited: boolean; targetGb: number | null; heavy: boolean; light: boolean; business: boolean } {
  const lower = text.toLowerCase();
  const wantsUnlimited = /\b(unlimited|unbegrenzt|flatrate|no limit)\b/.test(lower);
  const gbMatch = lower.match(/\b(\d{1,3})\s*gb\b/);
  const targetGb = gbMatch ? Number.parseInt(gbMatch[1], 10) : null;
  const heavy =
    wantsUnlimited ||
    /\b(heavy|work|remote|zoom|video|stream|streaming|hotspot|tether|laptop|nomad|power|viel)\b/.test(
      lower
    );
  const light = /\b(light|maps|whatsapp|cheap|budget|short|brief|wenig|günstig|city break)\b/.test(
    lower
  );
  const business = /\b(business|conference|messe|meeting|office|work|geschäft|geschäftsreise)\b/.test(
    lower
  );
  return { wantsUnlimited, targetGb, heavy, light, business };
}

export function matchTravelPlan(
  rawQuery: string,
  products: ShopProduct[]
): TravelPlanRecommendation | null {
  const query = rawQuery.trim();
  if (!query || products.length === 0) return null;

  const lower = query.toLowerCase();
  const detectedDays = extractStayDays(lower);
  const usage = extractRequestedGb(lower);

  const matchedRegionsSet = new Set<string>();
  const matchedPlacesSet = new Set<string>();
  const matchedSubHints = new Set<string>();

  for (const entry of PLACE_DICTIONARY) {
    for (const kw of entry.keywords) {
      if (containsKeyword(lower, kw)) {
        matchedRegionsSet.add(entry.region);
        // Display the capitalized keyword if it's specific (like Tokyo, Zurich, Bali), otherwise label
        const niceName =
          kw.length >= 3 && !['usa', 'nyc', 'eu', 'uk', 'uae', 'apac', 'mena'].includes(kw)
            ? kw
                .split(' ')
                .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
                .join(' ')
            : entry.label;
        matchedPlacesSet.add(niceName);
        if (entry.subHint) matchedSubHints.add(entry.subHint);
        break;
      }
    }
  }

  // Also check if customer typed words directly matching an admin-created product
  const queryTokens = lower
    .split(/[^a-z0-9äöüß]+/)
    .filter((t) => t.length >= 3 && !['for', 'the', 'and', 'with', 'stay', 'staying', 'going', 'travel', 'traveling', 'trip', 'days', 'week', 'weeks', 'month', 'nach', 'und', 'für', 'tage', 'wochen'].includes(t));

  const nonGlobalRegions = Array.from(matchedRegionsSet).filter((r) => r !== 'Global');
  const isMultiContinent = nonGlobalRegions.length >= 2;

  const scored = products.map((product) => {
    let score = 0;
    const pText = `${product.name} ${product.region} ${product.countriesSummary} ${product.description} ${product.badgeText}`.toLowerCase();
    const pDays = parseValidityDays(product.validityLabel);
    const pGb = parseDataGb(product.dataLabel);

    // 1. Region & multi-continent fit
    if (isMultiContinent) {
      if (product.region === 'Global') score += 95;
      else if (nonGlobalRegions.includes(product.region)) score += 25;
    } else if (matchedRegionsSet.size > 0) {
      if (matchedRegionsSet.has(product.region)) {
        score += 85;
      } else if (product.region === 'Global') {
        score += 20; // Global is always a safe fallback
      }
    } else {
      // Unknown location: prefer Global or direct text matches
      if (product.region === 'Global') score += 30;
    }

    // 2. Direct token overlap (ensures custom admin-created tariffs always match!)
    let tokenHits = 0;
    for (const token of queryTokens) {
      if (pText.includes(token)) {
        tokenHits += 1;
        score += 28;
      }
    }

    // 3. Sub-region specificity boosts
    if (matchedSubHints.has('japan-korea') && /japan|korea/.test(pText)) {
      score += 30;
    }
    if (matchedSubHints.has('usa') && /\busa\b|united states/.test(pText)) {
      score += 18;
      if (usage.business || usage.wantsUnlimited || (detectedDays !== null && detectedDays <= 7)) {
        if (/usa business|unlimited/.test(pText)) score += 32;
      }
    }
    if (matchedSubHints.has('cross-border') && /canada|mexico|north america/.test(pText)) {
      score += 28;
    }
    if (matchedSubHints.has('caribbean') && /caribbean/.test(pText)) {
      score += 30;
    }
    if (matchedSubHints.has('gulf') && /dubai|gulf|mena|uae/.test(pText)) {
      score += 30;
    }
    if (matchedSubHints.has('africa') && /africa|south africa|kenya|morocco/.test(pText)) {
      score += 32;
    }

    // 4. Stay duration fit
    if (detectedDays !== null) {
      if (pDays >= detectedDays) {
        score += 24;
        // Prefer the tightest validity window that covers the stay (don't waste a 30d plan if a 7d/15d matches well)
        const excess = pDays - detectedDays;
        if (excess <= 4) score += 16;
        else if (excess <= 10) score += 10;
        else score += 4;
      } else {
        // Penalize plans shorter than the stated stay
        score -= 32;
      }
    }

    // 5. Usage & data allowance fit
    if (usage.wantsUnlimited) {
      if (pGb >= 9000) score += 42;
      else if (pGb >= 50) score += 18;
    } else if (usage.targetGb !== null) {
      const diff = Math.abs(Math.min(pGb, 100) - usage.targetGb);
      if (diff === 0) score += 36;
      else if (pGb >= usage.targetGb && diff <= 10) score += 22;
      else if (pGb >= usage.targetGb) score += 10;
    } else if (usage.heavy) {
      if (pGb >= 50) score += 26;
      else if (pGb >= 20) score += 14;
    } else if (usage.light) {
      if (pGb <= 5) score += 24;
      else if (pGb <= 10) score += 12;
    } else if (detectedDays !== null) {
      // Natural heuristic when duration is given without explicit GB
      if (detectedDays <= 7 && pGb <= 10) score += 8;
      if (detectedDays >= 15 && pGb >= 10) score += 10;
    }

    // 6. Featured tie-breaker
    if (product.featured) score += 6;
    score -= product.sortOrder * 0.1;

    return { product, score, tokenHits };
  });

  scored.sort((a, b) => b.score - a.score);

  const best = scored[0].product;
  const alternatives = scored
    .slice(1)
    .filter((entry) => entry.score > 15 || entry.product.region === best.region || entry.product.region === 'Global')
    .slice(0, 2)
    .map((entry) => entry.product);

  const matchedPlaces = Array.from(matchedPlacesSet).slice(0, 4);
  const matchedRegions = isMultiContinent
    ? ['Global', ...nonGlobalRegions]
    : Array.from(matchedRegionsSet);

  // Build crisp, human-readable recommendation reason
  let reason: string;
  if (isMultiContinent) {
    reason = `Your trip spans multiple regions (${nonGlobalRegions.join(' + ')}), so a single Global eSIM keeps you connected across every stop without swapping profiles.`;
  } else if (matchedPlaces.length > 0 && detectedDays !== null) {
    reason = `Covers ${matchedPlaces.join(', ')} with ${best.dataLabel} valid for ${best.validityLabel} — sized to cover your ${detectedDays}-day stay.`;
  } else if (matchedPlaces.length > 0) {
    reason = `Direct coverage for ${matchedPlaces.join(', ')} (${best.countriesSummary || best.region}) with ${best.dataLabel} on ${best.speedLabel || '5G / LTE'}.`;
  } else if (detectedDays !== null) {
    reason = `Recommended ${best.region} tariff with ${best.dataLabel} for ${best.validityLabel} to fit your ${detectedDays}-day stay.`;
  } else {
    reason = `Best match in our catalog for "${query}" — ${best.dataLabel} valid for ${best.validityLabel} (${best.countriesSummary || best.region}).`;
  }

  return {
    query,
    bestMatch: best,
    alternatives,
    matchedPlaces,
    matchedRegions,
    detectedDays,
    reason,
  };
}
