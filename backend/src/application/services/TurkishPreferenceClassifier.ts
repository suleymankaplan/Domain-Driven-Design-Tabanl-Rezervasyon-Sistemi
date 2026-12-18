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
