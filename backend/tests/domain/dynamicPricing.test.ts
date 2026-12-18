import { describe, expect, it } from 'vitest';
import {
  DateRange,
  DynamicPricingService,
  Money,
  Room
} from '../../src/domain';

function makeRoom(price = 2000): Room {
  return Room.create({
    id: 'room-101',
    roomNumber: '101',
    name: 'Standart',
    type: 'STANDARD',
    capacity: 2,
    pricePerNight: Money.create(price, 'TRY'),
    amenities: ['Wi-Fi']
  });
}

describe('DynamicPricingService (Domain Service)', () => {
  const pricing = new DynamicPricingService();

  it('returns base price for weekday neutral-season stay with low occupancy and normal demand', () => {
    // 2026-10-13 (Tue) -> 2026-10-16 (Fri): October neutral season, 3 weekday nights, 12 days ahead
    const quote = pricing.quote({
      room: makeRoom(1800),
      dateRange: DateRange.create('2026-10-13', '2026-10-16'),
      now: new Date('2026-10-01T10:00:00.000Z'),
      occupiedRoomCount: 1,
      totalRoomCount: 5,
      demandLevel: 'NORMAL'
    });

    expect(quote.multiplier).toBe(1);
    expect(quote.seasonLabel).toBe('Standart sezon');
    expect(quote.effectivePricePerNight.amount).toBe(1800);
    expect(quote.totalPrice.amount).toBe(5400);
    expect(quote.factors).toEqual([]);
  });

  it('applies distinct seasonal pricing across winter, spring, summer, peak summer, and New Year', () => {
    const room = makeRoom(2000);

    // Winter low season (Nov weekday): -15%
    const winter = pricing.quote({
      room,
      dateRange: DateRange.create('2026-11-10', '2026-11-12'),
      now: new Date('2026-11-01T10:00:00.000Z'),
      occupiedRoomCount: 0,
      totalRoomCount: 5,
      demandLevel: 'NORMAL'
    });
    expect(winter.seasonLabel).toBe('Kış düşük sezonu');
    expect(winter.multiplier).toBe(0.85);
    expect(winter.effectivePricePerNight.amount).toBe(1700);

    // Spring season (May weekday): +15%
    const spring = pricing.quote({
      room,
      dateRange: DateRange.create('2026-05-12', '2026-05-14'),
      now: new Date('2026-05-01T10:00:00.000Z'),
      occupiedRoomCount: 0,
      totalRoomCount: 5,
      demandLevel: 'NORMAL'
    });
    expect(spring.seasonLabel).toBe('Bahar sezonu');
    expect(spring.multiplier).toBe(1.15);
    expect(spring.effectivePricePerNight.amount).toBe(2300);

    // June early summer (weekday): +45%
    const june = pricing.quote({
      room,
      dateRange: DateRange.create('2026-06-09', '2026-06-11'),
      now: new Date('2026-06-01T10:00:00.000Z'),
      occupiedRoomCount: 0,
      totalRoomCount: 5,
      demandLevel: 'NORMAL'
    });
    expect(june.seasonLabel).toBe('Yaz sezonu');
    expect(june.multiplier).toBe(1.45);
    expect(june.effectivePricePerNight.amount).toBe(2900);

    // Peak summer (July weekday): +65%
    const july = pricing.quote({
      room,
      dateRange: DateRange.create('2026-07-14', '2026-07-16'),
      now: new Date('2026-07-05T10:00:00.000Z'),
      occupiedRoomCount: 0,
      totalRoomCount: 5,
      demandLevel: 'NORMAL'
    });
    expect(july.seasonLabel).toBe('Yaz zirve sezonu');
    expect(july.multiplier).toBe(1.65);
    expect(july.effectivePricePerNight.amount).toBe(3300);

    // New Year holiday week (Dec 29 - Dec 31, Tue-Thu): +40%
    const newYear = pricing.quote({
      room,
      dateRange: DateRange.create('2026-12-29', '2026-12-31'),
      now: new Date('2026-12-18T10:00:00.000Z'),
      occupiedRoomCount: 0,
      totalRoomCount: 5,
      demandLevel: 'NORMAL'
    });
    expect(newYear.seasonLabel).toBe('Yılbaşı özel sezonu');
    expect(newYear.multiplier).toBe(1.4);
    expect(newYear.effectivePricePerNight.amount).toBe(2800);
  });

  it('applies occupancy surge tiers at 40%, 60%, and 80%', () => {
    const base = {
      room: makeRoom(2000),
      dateRange: DateRange.create('2026-10-13', '2026-10-15'),
      now: new Date('2026-10-01T10:00:00.000Z'),
      totalRoomCount: 5,
      demandLevel: 'NORMAL' as const
    };

    const q40 = pricing.quote({ ...base, occupiedRoomCount: 2 });
    expect(q40.multiplier).toBe(1.1);
    expect(q40.effectivePricePerNight.amount).toBe(2200);

    const q60 = pricing.quote({ ...base, occupiedRoomCount: 3 });
    expect(q60.multiplier).toBe(1.2);
    expect(q60.effectivePricePerNight.amount).toBe(2400);

    const q80 = pricing.quote({ ...base, occupiedRoomCount: 4 });
    expect(q80.multiplier).toBe(1.35);
    expect(q80.effectivePricePerNight.amount).toBe(2700);
  });

  it('stacks peak summer and weekend surcharges cleanly', () => {
    // 2026-07-10 (Fri) -> 2026-07-12 (Sun): July peak (+65%) + weekend (+15%) = +80%
    const quote = pricing.quote({
      room: makeRoom(2000),
      dateRange: DateRange.create('2026-07-10', '2026-07-12'),
      now: new Date('2026-07-01T10:00:00.000Z'),
      occupiedRoomCount: 0,
      totalRoomCount: 5,
      demandLevel: 'NORMAL'
    });

    expect(quote.multiplier).toBe(1.8);
    expect(quote.effectivePricePerNight.amount).toBe(3600);
    expect(quote.totalPrice.amount).toBe(7200);
    expect(quote.factors.map((f) => f.code)).toEqual(['SEASON', 'WEEKEND']);
  });

  it('applies last-minute surge within 3 days and early-bird discount at 30+ days', () => {
    const lastMinute = pricing.quote({
      room: makeRoom(2000),
      dateRange: DateRange.create('2026-10-03', '2026-10-05'),
      now: new Date('2026-10-01T10:00:00.000Z'),
      occupiedRoomCount: 0,
      totalRoomCount: 5,
      demandLevel: 'NORMAL'
    });
    // Sat night (1/2 -> +8% weekend) + last minute (+10%) = +18%
    expect(lastMinute.factors.some((f) => f.code === 'LAST_MINUTE')).toBe(true);

    const earlyBird = pricing.quote({
      room: makeRoom(2000),
      dateRange: DateRange.create('2026-10-13', '2026-10-15'),
      now: new Date('2026-09-01T10:00:00.000Z'),
      occupiedRoomCount: 0,
      totalRoomCount: 5,
      demandLevel: 'NORMAL'
    });
    expect(earlyBird.multiplier).toBe(0.9);
    expect(earlyBird.factors[0].code).toBe('EARLY_BIRD');
  });

  it('applies manual demand level and clamps extreme combined multipliers between 0.7 and 2.5', () => {
    const peak = pricing.quote({
      room: makeRoom(2000),
      dateRange: DateRange.create('2026-07-10', '2026-07-12'),
      now: new Date('2026-07-09T10:00:00.000Z'),
      occupiedRoomCount: 4,
      totalRoomCount: 5,
      demandLevel: 'PEAK'
    });
    // +65 (peak summer) +15 (weekend) +35 (occupancy) +10 (last minute) +40 (peak) = +165% -> clamped to 2.5
    expect(peak.multiplier).toBe(2.5);
    expect(peak.effectivePricePerNight.amount).toBe(5000);

    const low = pricing.quote({
      room: makeRoom(2000),
      dateRange: DateRange.create('2026-12-15', '2026-12-17'),
      now: new Date('2026-11-01T10:00:00.000Z'),
      occupiedRoomCount: 0,
      totalRoomCount: 5,
      demandLevel: 'LOW'
    });
    // -15 (winter) -10 (early bird) -10 (low demand) = -35% -> clamped to 0.7
    expect(low.multiplier).toBe(0.7);
    expect(low.effectivePricePerNight.amount).toBe(1400);
  });
});
