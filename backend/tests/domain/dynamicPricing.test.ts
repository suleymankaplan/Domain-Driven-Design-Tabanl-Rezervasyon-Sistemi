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

  it('returns base price for weekday off-season stay with low occupancy and normal demand', () => {
    // 2026-11-10 (Tue) -> 2026-11-13 (Fri): 3 weekday nights, 9 days ahead
    const quote = pricing.quote({
      room: makeRoom(1800),
      dateRange: DateRange.create('2026-11-10', '2026-11-13'),
      now: new Date('2026-11-01T10:00:00.000Z'),
      occupiedRoomCount: 1,
      totalRoomCount: 5,
      demandLevel: 'NORMAL'
    });

    expect(quote.multiplier).toBe(1);
    expect(quote.effectivePricePerNight.amount).toBe(1800);
    expect(quote.totalPrice.amount).toBe(5400);
    expect(quote.factors).toEqual([]);
  });

  it('applies occupancy surge tiers at 40%, 60%, and 80%', () => {
    const base = {
      room: makeRoom(2000),
      dateRange: DateRange.create('2026-11-10', '2026-11-12'),
      now: new Date('2026-11-01T10:00:00.000Z'),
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

  it('applies weekend and summer high-season surcharges', () => {
    // 2026-07-10 (Fri) -> 2026-07-12 (Sun): 2 weekend nights in July (+15% +20% = +35%)
    const quote = pricing.quote({
      room: makeRoom(2000),
      dateRange: DateRange.create('2026-07-10', '2026-07-12'),
      now: new Date('2026-07-01T10:00:00.000Z'),
      occupiedRoomCount: 0,
      totalRoomCount: 5,
      demandLevel: 'NORMAL'
    });

    expect(quote.multiplier).toBe(1.35);
    expect(quote.effectivePricePerNight.amount).toBe(2700);
    expect(quote.totalPrice.amount).toBe(5400);
    expect(quote.factors.map((f) => f.code)).toEqual(['WEEKEND', 'HIGH_SEASON']);
  });

  it('applies last-minute surge within 3 days and early-bird discount at 30+ days', () => {
    const lastMinute = pricing.quote({
      room: makeRoom(2000),
      dateRange: DateRange.create('2026-11-03', '2026-11-05'),
      now: new Date('2026-11-01T10:00:00.000Z'),
      occupiedRoomCount: 0,
      totalRoomCount: 5,
      demandLevel: 'NORMAL'
    });
    expect(lastMinute.multiplier).toBe(1.1);
    expect(lastMinute.factors[0].code).toBe('LAST_MINUTE');

    const earlyBird = pricing.quote({
      room: makeRoom(2000),
      dateRange: DateRange.create('2026-12-15', '2026-12-17'),
      now: new Date('2026-11-01T10:00:00.000Z'),
      occupiedRoomCount: 0,
      totalRoomCount: 5,
      demandLevel: 'NORMAL'
    });
    expect(earlyBird.multiplier).toBe(0.9);
    expect(earlyBird.factors[0].code).toBe('EARLY_BIRD');
  });

  it('applies manual demand level and clamps extreme combined multipliers between 0.75 and 2.0', () => {
    const peak = pricing.quote({
      room: makeRoom(2000),
      dateRange: DateRange.create('2026-07-10', '2026-07-12'),
      now: new Date('2026-07-09T10:00:00.000Z'),
      occupiedRoomCount: 4,
      totalRoomCount: 5,
      demandLevel: 'PEAK'
    });
    // +15 (weekend) +20 (season) +35 (occupancy) +10 (last minute) +40 (peak) = +120% -> clamped to 2.0
    expect(peak.multiplier).toBe(2);
    expect(peak.effectivePricePerNight.amount).toBe(4000);

    const low = pricing.quote({
      room: makeRoom(2000),
      dateRange: DateRange.create('2026-12-15', '2026-12-17'),
      now: new Date('2026-11-01T10:00:00.000Z'),
      occupiedRoomCount: 0,
      totalRoomCount: 5,
      demandLevel: 'LOW'
    });
    // -10 (early bird) -10 (low demand) = -20% -> 0.8
    expect(low.multiplier).toBe(0.8);
    expect(low.effectivePricePerNight.amount).toBe(1600);
  });
});
