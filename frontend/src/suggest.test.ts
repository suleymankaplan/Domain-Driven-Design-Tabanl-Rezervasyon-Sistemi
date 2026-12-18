import { it, expect } from 'vitest';
import { suggest } from './suggest';
import type { RoomDTO } from './types/api';

const rooms: RoomDTO[] = [
  { name: 'Standart', pricePerNight: 1800, available: true, capacity: 2, amenities: [] },
  { name: 'Deniz manzaralı', pricePerNight: 2900, available: true, capacity: 3, amenities: [] },
  { name: 'Teraslı', pricePerNight: 3100, available: false, capacity: 3, amenities: [] }
].map((room, i) => ({
  ...room,
  id: String(i),
  roomNumber: String(i),
  type: 'STANDARD' as const,
  currency: 'TRY' as const
}));

it('recognizes a Turkish preference and enforces the nightly limit', () => {
  expect(suggest('üç kişi denizi görmek istiyoruz 3000 TL', rooms, 2)).toMatchObject({
    guests: 3,
    preference: 'deniz',
    room: rooms[1]
  });
  expect(suggest('3 kişi 2500 TL', rooms, 2).room).toBeUndefined();
});

it('parses Turkish thousands separators, decimal thousands, and total budgets', () => {
  expect(suggest('3 kişi deniz 3.000 TL', rooms, 2).room).toBe(rooms[1]);
  expect(suggest('3 kişi deniz 3 bin TL', rooms, 2).room).toBe(rooms[1]);
  expect(suggest('2 kişi 2,5 bin TL', rooms, 2).room).toBe(rooms[0]);
  expect(suggest('3 kişi deniz 2,5 bin TL', rooms, 2).room).toBeUndefined();
  expect(suggest('2 kişi toplam 3.500 TL', rooms, 2, 2).room).toBeUndefined();
  expect(suggest('2 kişi toplam 4.000 TL', rooms, 2, 2).room).toBe(rooms[0]);
});

it('excludes unavailable rooms and falls back to the cheapest eligible room', () => {
  expect(suggest('teraslı', rooms, 2).room).toBeUndefined();
  expect(suggest('fark etmez', rooms, 2).room).toBe(rooms[0]);
  expect(suggest('5 kişi', rooms, 2).room).toBeUndefined();
});
