import { Room } from '../entities/Room';
import { DateRange, toUtcDateString } from '../value-objects/DateRange';
import { DEMAND_LEVEL_META, DemandLevel } from '../value-objects/DemandLevel';
import { Money } from '../value-objects/Money';

export type PricingFactorCode =
  | 'OCCUPANCY'
  | 'WEEKEND'
  | 'HIGH_SEASON'
  | 'LAST_MINUTE'
  | 'EARLY_BIRD'
  | 'DEMAND_LEVEL';

export interface PricingFactor {
  code: PricingFactorCode;
  label: string;
  percent: number;
}

export interface PriceQuote {
  basePricePerNight: Money;
  effectivePricePerNight: Money;
  baseTotalPrice: Money;
  totalPrice: Money;
  multiplier: number;
  occupancyRate: number;
  demandLevel: DemandLevel;
  factors: PricingFactor[];
}

export interface PricingContext {
  room: Room;
  dateRange: DateRange;
  now: Date;
  occupiedRoomCount: number;
  totalRoomCount: number;
  demandLevel: DemandLevel;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MIN_MULTIPLIER = 0.75;
const MAX_MULTIPLIER = 2.0;

function parseUtcMidnight(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function isPeakSeasonNight(utcDate: Date): boolean {
  const month = utcDate.getUTCMonth() + 1; // 1..12
  const day = utcDate.getUTCDate();
  // Summer high season (June - August) or New Year holiday week (Dec 28 - Jan 3)
  if (month >= 6 && month <= 8) return true;
  if (month === 12 && day >= 28) return true;
  if (month === 1 && day <= 3) return true;
  return false;
}

function isWeekendNight(utcDate: Date): boolean {
  const dayOfWeek = utcDate.getUTCDay(); // 5 = Friday, 6 = Saturday
  return dayOfWeek === 5 || dayOfWeek === 6;
}

/**
 * Pure DDD Domain Service that computes dynamic room pricing from
 * real occupancy, calendar/seasonality rules, booking lead time,
 * and the active demand policy level.
 */
export class DynamicPricingService {
  public quote(context: PricingContext): PriceQuote {
    const {
      room,
      dateRange,
      now,
      occupiedRoomCount,
      totalRoomCount,
      demandLevel
    } = context;

    const nights = dateRange.nights();
    const baseNightAmount = room.pricePerNight.amount;
    const currency = room.pricePerNight.currency;

    const factors: PricingFactor[] = [];

    // 1. Per-night calendar & seasonality check
    const checkInMs = parseUtcMidnight(dateRange.checkIn);
    let weekendNights = 0;
    let peakSeasonNights = 0;

    for (let i = 0; i < nights; i += 1) {
      const nightDate = new Date(checkInMs + i * MS_PER_DAY);
      if (isWeekendNight(nightDate)) weekendNights += 1;
      if (isPeakSeasonNight(nightDate)) peakSeasonNights += 1;
    }

    const weekendPercent =
      weekendNights > 0 ? Math.round((weekendNights / nights) * 15) : 0;
    if (weekendPercent > 0) {
      factors.push({
        code: 'WEEKEND',
        label:
          weekendNights === nights
            ? 'Hafta sonu tarifesi'
            : `Hafta sonu (${weekendNights}/${nights} gece)`,
        percent: weekendPercent
      });
    }

    const peakSeasonPercent =
      peakSeasonNights > 0 ? Math.round((peakSeasonNights / nights) * 20) : 0;
    if (peakSeasonPercent > 0) {
      factors.push({
        code: 'HIGH_SEASON',
        label: 'Yüksek sezon',
        percent: peakSeasonPercent
      });
    }

    // 2. Real hotel occupancy rate for the selected date range
    const safeTotal = Math.max(1, totalRoomCount);
    const safeOccupied = Math.max(0, Math.min(occupiedRoomCount, safeTotal));
    const occupancyRate = Math.round((safeOccupied / safeTotal) * 100) / 100;

    let occupancyPercent = 0;
    let occupancyLabel = '';
    if (occupancyRate >= 0.8) {
      occupancyPercent = 35;
      occupancyLabel = 'Kritik doluluk · Son odalar';
    } else if (occupancyRate >= 0.6) {
      occupancyPercent = 20;
      occupancyLabel = 'Yüksek doluluk';
    } else if (occupancyRate >= 0.4) {
      occupancyPercent = 10;
      occupancyLabel = 'Artan doluluk';
    }

    if (occupancyPercent > 0) {
      factors.push({
        code: 'OCCUPANCY',
        label: occupancyLabel,
        percent: occupancyPercent
      });
    }

    // 3. Lead-time adjustment (last-minute surge vs early-bird discount)
    const todayMs = parseUtcMidnight(toUtcDateString(now));
    const daysUntilCheckIn = Math.round((checkInMs - todayMs) / MS_PER_DAY);

    let leadTimePercent = 0;
    if (daysUntilCheckIn >= 0 && daysUntilCheckIn <= 3) {
      leadTimePercent = 10;
      factors.push({
        code: 'LAST_MINUTE',
        label: 'Son dakika talebi',
        percent: 10
      });
    } else if (daysUntilCheckIn >= 30) {
      leadTimePercent = -10;
      factors.push({
        code: 'EARLY_BIRD',
        label: 'Erken rezervasyon indirimi',
        percent: -10
      });
    }

    // 4. Manual / simulated demand level multiplier
    const demandMeta = DEMAND_LEVEL_META[demandLevel];
    if (demandMeta.adjustmentPercent !== 0) {
      factors.push({
        code: 'DEMAND_LEVEL',
        label:
          demandMeta.adjustmentPercent > 0
            ? `${demandMeta.label} çarpanı`
            : `${demandMeta.label} indirimi`,
        percent: demandMeta.adjustmentPercent
      });
    }

    const totalPercent =
      weekendPercent +
      peakSeasonPercent +
      occupancyPercent +
      leadTimePercent +
      demandMeta.adjustmentPercent;

    const rawMultiplier = 1 + totalPercent / 100;
    const clampedMultiplier =
      Math.round(
        Math.min(MAX_MULTIPLIER, Math.max(MIN_MULTIPLIER, rawMultiplier)) * 100
      ) / 100;

    // Keep nightly price as a whole currency unit so nightly * nights === totalPrice with zero rounding drift
    const effectiveNightAmount = Math.round(baseNightAmount * clampedMultiplier);
    const totalAmount = effectiveNightAmount * nights;

    return {
      basePricePerNight: room.pricePerNight,
      effectivePricePerNight: Money.create(effectiveNightAmount, currency),
      baseTotalPrice: Money.create(baseNightAmount * nights, currency),
      totalPrice: Money.create(totalAmount, currency),
      multiplier: clampedMultiplier,
      occupancyRate,
      demandLevel,
      factors
    };
  }
}
