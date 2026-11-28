import { Money, Room, RoomType } from '../../domain';

export interface RoomSeedData {
  id: string;
  roomNumber: string;
  name: string;
  type: RoomType;
  capacity: number;
  pricePerNight: number;
  currency: 'TRY';
  amenities: string[];
}

export const DEFAULT_ROOMS_SEED: readonly RoomSeedData[] = [
  {
    id: 'room-101',
    roomNumber: '101',
    name: 'Standart Şehir Manzaralı',
    type: 'STANDARD',
    capacity: 2,
    pricePerNight: 1800,
    currency: 'TRY',
    amenities: ['Wi-Fi', 'Klima', 'Smart TV', 'Çalışma Masası']
  },
  {
    id: 'room-102',
    roomNumber: '102',
    name: 'Standart Bahçe Manzaralı',
    type: 'STANDARD',
    capacity: 2,
    pricePerNight: 1950,
    currency: 'TRY',
    amenities: ['Wi-Fi', 'Klima', 'Smart TV', 'Balkon']
  },
  {
    id: 'room-201',
    roomNumber: '201',
    name: 'Deluxe Deniz Manzaralı',
    type: 'DELUXE',
    capacity: 3,
    pricePerNight: 2900,
    currency: 'TRY',
    amenities: [
      'Wi-Fi',
      'Klima',
      'Smart TV',
      'Minibar',
      'Deniz Manzarası',
      'Kahve Makinesi'
    ]
  },
  {
    id: 'room-202',
    roomNumber: '202',
    name: 'Deluxe Teraslı',
    type: 'DELUXE',
    capacity: 3,
    pricePerNight: 3100,
    currency: 'TRY',
    amenities: [
      'Wi-Fi',
      'Klima',
      'Smart TV',
      'Minibar',
      'Özel Teras',
      'Oturma Alanı'
    ]
  },
  {
    id: 'room-301',
    roomNumber: '301',
    name: 'Panoramik Kral Suit',
    type: 'SUITE',
    capacity: 4,
    pricePerNight: 4800,
    currency: 'TRY',
    amenities: [
      'Wi-Fi',
      'Klima',
      'Smart TV',
      'Minibar',
      'Jakuzi',
      'Panoramik Balkon',
      'Ayrı Salon'
    ]
  }
];

export function createDefaultRooms(): Room[] {
  return DEFAULT_ROOMS_SEED.map((seed) =>
    Room.create({
      id: seed.id,
      roomNumber: seed.roomNumber,
      name: seed.name,
      type: seed.type,
      capacity: seed.capacity,
      pricePerNight: Money.create(seed.pricePerNight, seed.currency),
      amenities: [...seed.amenities]
    })
  );
}
