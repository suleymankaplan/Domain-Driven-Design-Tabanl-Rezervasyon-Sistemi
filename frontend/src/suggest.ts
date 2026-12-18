import type { RoomDTO } from './types/api';

// Character trigram nearest-neighbour classifier for short Turkish preferences.
const examples = [
  ['deniz', 'deniz manzaralı|denizi görmek|denize bakan|sahil manzarası'],
  ['teras', 'teraslı|terasta oturmak|özel teras'],
  ['balkon', 'balkonlu|balkonda oturmak|balkon'],
  ['jakuzi', 'jakuzili|jakuzi|köpük banyosu'],
  ['bahçe', 'bahçeye bakan|bahçe manzarası'],
  ['çalışma', 'çalışma masası|ders çalışacağım|bilgisayarla çalışmak'],
  ['suit', 'suit|süit|lüks süit|ayrı salon'],
  ['şehir', 'şehir manzaralı|şehre bakan|şehir manzarası'],
  ['', 'ekonomik|ucuz|hesaplı|uygun fiyatlı']
];

function grams(s: string) {
  const normalized = s.replace(/[^\p{L}\p{N}\s]/gu, ' ');
  return new Set(
    normalized
      .split(/\s+/)
      .filter((word) => word.length >= 3)
      .flatMap((word) =>
        Array.from({ length: word.length - 2 }, (_, i) => word.slice(i, i + 3))
      )
  );
}

const samples = examples.flatMap(([label, phrases]) =>
  phrases.split('|').map((phrase) => ({ label, features: grams(phrase) }))
);

function parseBudget(query: string): { budget: number; total: boolean } {
  const sanitized = query.replace(/(\d)\.(?=\d{3}(?:\D|$))/g, '$1');
  const match = sanitized.match(
    /(?:^|[^\d.,])(\d+(?:[.,]\d+)?)\s*(bin\s*)?(?:tl|₺|lira)(?=$|[^\p{L}\p{N}])/iu
  );
  if (!match) {
    return { budget: Infinity, total: false };
  }
  const amount = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(amount) || amount <= 0) {
    return { budget: Infinity, total: false };
  }
  return {
    budget: Math.round(amount * (match[2] ? 1000 : 1)),
    total: sanitized.includes('toplam')
  };
}

export function suggest(
  text: string,
  rooms: RoomDTO[],
  defaultCount: number,
  nights = 1
) {
  const query = text.toLocaleLowerCase('tr');
  const countMatch = query.match(
    /(\d+|bir|iki|üç|dört|beş|altı)\s*kişi|^(\d+)$/
  );
  const count = countMatch?.[1] || countMatch?.[2];
  const words = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı'];
  const guests = count
    ? words.includes(count)
      ? words.indexOf(count)
      : Number(count)
    : /eşimle|ikimiz|çift/.test(query)
      ? 2
      : /tek başıma|yalnız/.test(query)
        ? 1
        : defaultCount;

  const { budget, total } = parseBudget(query);
  const features = grams(query);
  let score = 0;
  let label = '';
  for (const sample of samples) {
    if (features.size === 0 || sample.features.size === 0) continue;
    const common = [...sample.features].filter((g) => features.has(g)).length;
    const cosine = common / Math.sqrt(features.size * sample.features.size);
    if (cosine > score) {
      label = sample.label;
      score = cosine;
    }
  }
  if (score < 0.25) label = '';

  const effectiveNights = Math.max(1, nights);
  const candidates = rooms
    .filter(
      (r) =>
        r.available &&
        guests > 0 &&
        r.capacity >= guests &&
        r.pricePerNight * (total ? effectiveNights : 1) <= budget
    )
    .sort((a, b) => a.pricePerNight - b.pricePerNight);

  const matched = candidates
    .filter((r) =>
      [r.name, ...r.amenities].join(' ').toLocaleLowerCase('tr').includes(label)
    )
    .slice(0, 3);

  return {
    room: matched[0],
    rooms: matched,
    guests,
    preference: label || 'en düşük fiyat'
  };
}
