import { Room } from '../entities/Room';
import { DateRange, toUtcDateString } from '../value-objects/DateRange';
import { DEMAND_LEVEL_META, DemandLevel } from '../value-objects/DemandLevel';
import { Money } from '../value-objects/Money';

export type PricingFactorCode =
  | 'OCCUPANCY'
  | 'WEEKEND'
  | 'SEASON'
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
  seasonLabel: string;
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

interface SeasonInfo {
  percent: number;
  label: string;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MIN_MULTIPLIER = 0.7;
const MAX_MULTIPLIER = 2.5;

function parseUtcMidnight(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function getNightSeason(utcDate: Date): SeasonInfo {
  const month = utcDate.getUTCMonth() + 1; // 1..12
  const day = utcDate.getUTCDate();

  // New Year holiday week (Dec 28 - Jan 3)
  if ((month === 12 && day >= 28) || (month === 1 && day <= 3)) {
    return { percent: 40, label: 'Yılbaşı özel sezonu' };
  }

  // Peak summer (July - August)
  if (month === 7 || month === 8) {
    return { percent: 65, label: 'Yaz zirve sezonu' };
  }

  // Early summer (June)
  if (month === 6) {
    return { percent: 45, label: 'Yaz sezonu' };
  }

  // Spring / shoulder high demand (April, May, September)
  if (month === 4 || month === 5 || month === 9) {
    return { percent: 15, label: 'Bahar sezonu' };
  }

  // Neutral transition months (March, October)
  if (month === 3 || month === 10) {
    return { percent: 0, label: 'Standart sezon' };
  }

  // Low winter season (November, December before 28th, January after 3rd, February)
  return { percent: -15, label: 'Kış düşük sezonu' };
}

function isWeekendNight(utcDate: Date): boolean {
  const dayOfWeek = utcDate.getUTCDay(); // 5 = Friday, 6 = Saturday
  return dayOfWeek === 5 || dayOfWeek === 6;
}

/**
 * Pure DDD Domain Service that computes dynamic room pricing from
 * seasonal demand curves, weekend nights, real occupancy, booking lead time,
 * and the active reception demand policy level.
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

    // 1. Per-night seasonality & weekend tariff
    const checkInMs = parseUtcMidnight(dateRange.checkIn);
    let weekendNights = 0;
    let seasonPercentSum = 0;
    const seasonCounts = new Map<string, { count: number; percent: number }>();

    for (let i = 0; i < nights; i += 1) {
      const nightDate = new Date(checkInMs + i * MS_PER_DAY);
      if (isWeekendNight(nightDate)) weekendNights += 1;

      const season = getNightSeason(nightDate);
      seasonPercentSum += season.percent;
      const existing = seasonCounts.get(season.label);
      if (existing) {
        existing.count += 1;
      } else {
        seasonCounts.set(season.label, { count: 1, percent: season.percent });
      }
    }

    // Pick dominant season label (most nights, breaking ties by strongest absolute effect)
    let seasonLabel = 'Standart sezon';
    let bestCount = -1;
    let bestAbsPercent = -1;
    for (const [label, stats] of seasonCounts) {
      const absP = Math.abs(stats.percent);
      if (
        stats.count > bestCount ||
        (stats.count === bestCount && absP > bestAbsPercent)
      ) {
        seasonLabel = label;
        bestCount = stats.count;
        bestAbsPercent = absP;
      }
    }

    const seasonPercent = Math.round(seasonPercentSum / nights);
    if (seasonPercent !== 0) {
      factors.push({
        code: 'SEASON',
        label: seasonLabel,
        percent: seasonPercent
      });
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
      seasonPercent +
      weekendPercent +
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
      seasonLabel,
      factors
    };
  }
}
