// Hybrid Turkish preference extractor: exact domain keywords + character trigram k-NN cosine similarity.

const DIRECT_KEYWORDS: ReadonlyArray<readonly [string, string]> = [
  ['deniz', 'deniz'],
  ['teras', 'teras'],
  ['balkon', 'balkon'],
  ['jakuzi', 'jakuzi'],
  ['bahçe', 'bahçe'],
  ['çalışma', 'çalışma'],
  ['süit', 'suit'],
  ['suit', 'suit'],
  ['şehir', 'şehir']
];

const EXAMPLES: ReadonlyArray<readonly [string, string]> = [
  ['deniz', 'deniz manzaralı|denizi görmek|denize bakan|sahil manzarası|boğaz manzaralı'],
  ['teras', 'teraslı|terasta oturmak|özel teras|geniş teras'],
  ['balkon', 'balkonlu|balkonda oturmak|panoramik balkon|balkon'],
  ['jakuzi', 'jakuzili|jakuzi|köpük banyosu|spa küvet'],
  ['bahçe', 'bahçeye bakan|bahçe manzarası|bahçeli|yeşillik'],
  ['çalışma', 'çalışma masası|ders çalışacağım|bilgisayarla çalışmak|ofis masası|iş seyahati'],
  ['suit', 'suit|lüks süit|kral suit|ayrı salon'],
  ['şehir', 'şehir manzaralı|şehre bakan|şehir manzarası'],
  ['', 'ekonomik|ucuz|hesaplı|uygun fiyatlı|en ucuz']
];

function extractTrigrams(input: string): Set<string> {
  const normalized = input.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  return new Set(
    normalized
      .split(/\s+/)
      .filter((word) => word.length >= 3)
      .flatMap((word) =>
        Array.from({ length: word.length - 2 }, (_, idx) =>
          word.slice(idx, idx + 3)
        )
      )
  );
}

const SAMPLES = EXAMPLES.flatMap(([label, phrases]) =>
  phrases.split('|').map((phrase) => ({
    label,
    features: extractTrigrams(phrase)
  }))
);

export interface PreferenceClassification {
  preference: string | null;
  clearPreference: boolean;
}

export function classifyTurkishPreference(
  normalizedQuery: string
): PreferenceClassification {
  if (
    /fark\s*etmez|herhangi|özellik\s*(?:önemli değil|fark\s*etmez|yok)|tercih(?:im)?\s*yok/.test(
      normalizedQuery
    )
  ) {
    return { preference: null, clearPreference: true };
  }

  for (const [token, label] of DIRECT_KEYWORDS) {
    if (normalizedQuery.includes(token)) {
      return { preference: label, clearPreference: false };
    }
  }

  const features = extractTrigrams(normalizedQuery);
  if (features.size === 0) {
    return { preference: null, clearPreference: false };
  }

  let bestScore = 0;
  let bestLabel = '';

  for (const sample of SAMPLES) {
    if (sample.features.size === 0) continue;
    let common = 0;
    for (const gram of sample.features) {
      if (features.has(gram)) common += 1;
    }
    const cosine = common / Math.sqrt(features.size * sample.features.size);
    if (cosine > bestScore) {
      bestScore = cosine;
      bestLabel = sample.label;
    }
  }

  if (bestScore < 0.25) {
    return { preference: null, clearPreference: false };
  }

  if (bestLabel === '') {
    return { preference: null, clearPreference: true };
  }

  return { preference: bestLabel, clearPreference: false };
}

export interface ParsedBudget {
  budget: number | null;
  total: boolean;
  clearBudget: boolean;
}

export function parseTurkishBudget(normalizedQuery: string): ParsedBudget {
  if (
    /bütçe\s*(?:önemli değil|sınırı yok|fark\s*etmez|yok)|sınırsız bütçe|limiti?\s*kaldır/.test(
      normalizedQuery
    )
  ) {
    return { budget: null, total: false, clearBudget: true };
  }

  // Strip Turkish thousands separators (e.g. 3.000 -> 3000) while preserving decimal values like 2.5 bin
  const sanitized = normalizedQuery.replace(/(\d)\.(?=\d{3}(?:\D|$))/g, '$1');
  const match = sanitized.match(
    /(?:^|[^\d.,])(\d+(?:[.,]\d+)?)\s*(bin\s*)?(?:tl|₺|lira)(?=$|[^\p{L}\p{N}])/iu
  );

  if (!match) {
    return { budget: null, total: false, clearBudget: false };
  }

  const amount = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(amount) || amount <= 0) {
    return { budget: null, total: false, clearBudget: false };
  }

  const multiplier = match[2] ? 1000 : 1;
  return {
    budget: Math.round(amount * multiplier),
    total: sanitized.includes('toplam'),
    clearBudget: false
  };
}

export function stripBudgetExpressions(normalizedQuery: string): string {
  const sanitized = normalizedQuery.replace(/(\d)\.(?=\d{3}(?:\D|$))/g, '$1');
  return sanitized.replace(
    /\d+(?:[.,]\d+)?\s*(?:bin\s*)?(?:tl|₺|lira)(?=$|[^\p{L}\p{N}])/giu,
    ''
  );
}

const NUMBER_WORDS = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı'];

export function parseTurkishGuestCount(normalizedQuery: string): number | null {
  const match = normalizedQuery.match(
    /(\d+|bir|iki|üç|dört|beş|altı)\s*kişi|^(\d+)$/
  );
  const raw = match?.[1] || match?.[2];
  if (raw) {
    const idx = NUMBER_WORDS.indexOf(raw);
    const value = idx > 0 ? idx : Number(raw);
    return Number.isInteger(value) && value > 0 ? value : null;
  }

  if (/eşimle|ikimiz|çift/.test(normalizedQuery)) {
    return 2;
  }

  if (/tek başıma|yalnız|sadece ben/.test(normalizedQuery)) {
    return 1;
  }

  return null;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const TURKISH_MONTHS: ReadonlyArray<readonly [string, number]> = [
  ['ocak', 1],
  ['şubat', 2],
  ['mart', 3],
  ['nisan', 4],
  ['mayıs', 5],
  ['haziran', 6],
  ['temmuz', 7],
  ['ağustos', 8],
  ['eylül', 9],
  ['ekim', 10],
  ['kasım', 11],
  ['aralık', 12]
];

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
}

function nextOccurrenceOfMonthDay(
  todayUtc: Date,
  month: number,
  day: number
): Date {
  const year = todayUtc.getUTCFullYear();
  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (candidate.getTime() >= todayUtc.getTime()) {
    return candidate;
  }
  return new Date(Date.UTC(year + 1, month - 1, day));
}

function parseNights(normalizedQuery: string, fallbackNights: number): number {
  const match = normalizedQuery.match(/(\d+)\s*(?:gece|gün)/);
  if (!match) return fallbackNights;
  const parsed = Number(match[1]);
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 30) {
    return parsed;
  }
  return fallbackNights;
}

export type ParsedTemporalIntent =
  | { kind: 'exact'; checkIn: string; checkOut: string }
  | { kind: 'window'; start: string; end: string; nights: number };

function endOfUtcMonth(year: number, month: number): Date {
  return new Date(Date.UTC(year, month, 0));
}

function nextMonthWindow(
  todayUtc: Date,
  month: number,
  nights: number
): ParsedTemporalIntent {
  const year = todayUtc.getUTCFullYear();
  let start = new Date(Date.UTC(year, month - 1, 1));
  let end = endOfUtcMonth(year, month);

  if (addUtcDays(todayUtc, nights).getTime() > end.getTime()) {
    start = new Date(Date.UTC(year + 1, month - 1, 1));
    end = endOfUtcMonth(year + 1, month);
  } else if (todayUtc.getTime() > start.getTime()) {
    start = todayUtc;
  }

  return {
    kind: 'window',
    start: formatUtcDate(start),
    end: formatUtcDate(end),
    nights
  };
}

function nextSeasonWindow(
  todayUtc: Date,
  startMonth: number,
  endMonth: number,
  nights: number
): ParsedTemporalIntent {
  const year = todayUtc.getUTCFullYear();
  const wrapsYear = endMonth < startMonth;

  const buildBounds = (baseYear: number) => {
    const start = new Date(Date.UTC(baseYear, startMonth - 1, 1));
    const endYear = wrapsYear ? baseYear + 1 : baseYear;
    const end = endOfUtcMonth(endYear, endMonth);
    return { start, end };
  };

  let bounds = buildBounds(year);
  if (wrapsYear && todayUtc.getUTCMonth() + 1 <= endMonth) {
    bounds = buildBounds(year - 1);
  }

  if (addUtcDays(todayUtc, nights).getTime() > bounds.end.getTime()) {
    bounds = buildBounds(bounds.start.getUTCFullYear() + 1);
  }

  const effectiveStart =
    todayUtc.getTime() > bounds.start.getTime() ? todayUtc : bounds.start;

  return {
    kind: 'window',
    start: formatUtcDate(effectiveStart),
    end: formatUtcDate(bounds.end),
    nights
  };
}

/**
 * Extracts either an exact stay range (e.g. "15-18 temmuz", "yılbaşında",
 * "hafta sonu") or a searchable calendar window (e.g. "temmuz ayı", "yazın",
 * "baharda", "kışın") from Turkish text.
 */
export function parseTurkishDateRange(
  normalizedQuery: string,
  now: Date,
  fallbackNights: number
): ParsedTemporalIntent | null {
  const todayUtc = startOfUtcDay(now);
  const nights = parseNights(normalizedQuery, Math.max(1, fallbackNights));

  // 1. Explicit ISO dates (e.g. "2027-07-15 2027-07-18" or "2027-07-15")
  const isoDates = normalizedQuery.match(/\b\d{4}-\d{2}-\d{2}\b/g);
  if (isoDates && isoDates.length >= 2) {
    return { kind: 'exact', checkIn: isoDates[0], checkOut: isoDates[1] };
  }
  if (isoDates && isoDates.length === 1) {
    const [y, m, d] = isoDates[0].split('-').map(Number);
    const start = new Date(Date.UTC(y, m - 1, d));
    return {
      kind: 'exact',
      checkIn: isoDates[0],
      checkOut: formatUtcDate(addUtcDays(start, nights))
    };
  }

  // 2. Explicit day range with month name (e.g. "15-18 temmuz", "15 ile 18 ağustos")
  for (const [monthName, monthNum] of TURKISH_MONTHS) {
    const rangeRegex = new RegExp(
      `(\\d{1,2})\\s*(?:-|–|ile)\\s*(\\d{1,2})\\s*${monthName}`,
      'i'
    );
    const rangeMatch = normalizedQuery.match(rangeRegex);
    if (rangeMatch) {
      const startDay = Number(rangeMatch[1]);
      const endDay = Number(rangeMatch[2]);
      if (startDay >= 1 && startDay <= 31 && endDay > startDay && endDay <= 31) {
        const start = nextOccurrenceOfMonthDay(todayUtc, monthNum, startDay);
        const end = new Date(
          Date.UTC(start.getUTCFullYear(), monthNum - 1, endDay)
        );
        return {
          kind: 'exact',
          checkIn: formatUtcDate(start),
          checkOut: formatUtcDate(end)
        };
      }
    }

    const singleDayRegex = new RegExp(`(\\d{1,2})\\s*${monthName}`, 'i');
    const singleMatch = normalizedQuery.match(singleDayRegex);
    if (singleMatch) {
      const day = Number(singleMatch[1]);
      if (day >= 1 && day <= 31) {
        const start = nextOccurrenceOfMonthDay(todayUtc, monthNum, day);
        return {
          kind: 'exact',
          checkIn: formatUtcDate(start),
          checkOut: formatUtcDate(addUtcDays(start, nights))
        };
      }
    }
  }

  // 3. New Year holiday ("yılbaşı", "yılbaşında", "yeni yıl")
  if (/yılbaş|yeni\s*yıl/.test(normalizedQuery)) {
    const start = nextOccurrenceOfMonthDay(todayUtc, 12, 30);
    return {
      kind: 'exact',
      checkIn: formatUtcDate(start),
      checkOut: formatUtcDate(addUtcDays(start, nights))
    };
  }

  // 4. Month name without specific day (e.g. "temmuz ayı için", "temmuzda") -> full month window
  for (const [monthName, monthNum] of TURKISH_MONTHS) {
    const monthRegex = new RegExp(`(?:^|[^\\p{L}])${monthName}`, 'iu');
    if (monthRegex.test(normalizedQuery)) {
      return nextMonthWindow(todayUtc, monthNum, nights);
    }
  }

  // 5. Seasonal phrases -> full seasonal window
  if (/(?:^|[^\p{L}])yaz(?:ın|a|da|\s+(?:ay|tatil|dönem|sezon))/iu.test(normalizedQuery)) {
    return nextSeasonWindow(todayUtc, 6, 8, nights);
  }

  if (/(?:^|[^\p{L}])(?:ilk)?bahar/iu.test(normalizedQuery)) {
    return nextSeasonWindow(todayUtc, 4, 5, nights);
  }

  if (/(?:^|[^\p{L}])(?:sonbahar|güz)/iu.test(normalizedQuery)) {
    return nextSeasonWindow(todayUtc, 9, 11, nights);
  }

  if (/(?:^|[^\p{L}])kış(?:ın|a|ta|\s+(?:ay|tatil|dönem|sezon))/iu.test(normalizedQuery)) {
    return nextSeasonWindow(todayUtc, 12, 2, nights);
  }

  // 6. Weekend ("hafta sonu")
  if (/hafta\s*sonu/.test(normalizedQuery)) {
    const dayOfWeek = todayUtc.getUTCDay(); // 0=Sun..5=Fri..6=Sat
    let daysUntilFriday = (5 - dayOfWeek + 7) % 7;
    if (daysUntilFriday === 0) daysUntilFriday = 7;
    const friday = addUtcDays(todayUtc, daysUntilFriday);
    return {
      kind: 'exact',
      checkIn: formatUtcDate(friday),
      checkOut: formatUtcDate(addUtcDays(friday, Math.max(2, nights)))
    };
  }

  return null;
}
