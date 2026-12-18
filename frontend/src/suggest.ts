import type { RoomDTO } from './types/api';

// Character trigram nearest-neighbour classifier for short Turkish preferences.
const examples = [
  ['deniz', 'deniz manzaralı|denizi görmek|denize bakan|sahil manzarası'],
  ['teras', 'teraslı|terasta oturmak|özel teras'],
  ['balkon', 'balkonlu|balkonda oturmak|balkon'],
  ['jakuzi', 'jakuzili|jakuzi|köpük banyosu'],
  ['bahçe', 'bahçeye bakan|bahçe manzarası'],
  ['çalışma', 'çalışma masası|ders çalışacağım|bilgisayarla çalışmak'],
  ['suit', 'suit|lüks süit|ayrı salon'],
  ['', 'ekonomik|ucuz|hesaplı|uygun fiyatlı']
];
function grams(s: string) {
  return new Set(s.split(/\s+/).flatMap(word =>
    Array.from({ length: Math.max(0, word.length - 2) }, (_, i) => word.slice(i, i + 3))));
}
const samples = examples.flatMap(([label, phrases]) =>
  phrases.split('|').map(phrase => ({ label, features: grams(phrase) })));

export function suggest(text: string, rooms: RoomDTO[], defaultCount: number) {
  const query = text.toLocaleLowerCase('tr');
  const count = query.match(/(\d+|bir|iki|üç|dört|beş|altı)\s*kişi/)?.[1];
  const words = ['','bir','iki','üç','dört','beş','altı'];
  const guests = count ? (words.includes(count) ? words.indexOf(count) : Number(count)) : defaultCount;
  const budget = Number(query.match(/(\d+)\s*(?:tl|₺|lira)/)?.[1] ?? Infinity);
  const features = grams(query);
  let score = 0;
  let label = '';
  for (const sample of samples) {
    const common = [...sample.features].filter(g => features.has(g)).length;
    const cosine = common / Math.sqrt(features.size * sample.features.size);
    if (cosine > score) { label = sample.label; score = cosine; }
  }
  if (score < 0.25) label = '';
  const candidates = rooms.filter(r => r.available && guests > 0 && r.capacity >= guests &&
    r.pricePerNight <= budget).sort((a,b) => a.pricePerNight - b.pricePerNight);
  const room = candidates.find(r => [r.name, ...r.amenities].join(' ').toLocaleLowerCase('tr').includes(label));
  return { room, guests, preference: label || 'en düşük fiyat' };
}
