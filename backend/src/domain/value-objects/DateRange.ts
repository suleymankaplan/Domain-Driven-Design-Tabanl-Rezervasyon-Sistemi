import {
  InvalidDateRangeError,
  MaxStayExceededError
} from '../errors/DomainError';

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const MAX_STAY_NIGHTS = 30;

function parseStrictUtcDate(dateStr: unknown): { value: string; utcMs: number } {
  if (typeof dateStr !== 'string') {
    throw new InvalidDateRangeError(
      'Tarih değeri YYYY-AA-GG biçiminde metin olmalıdır.',
      { provided: dateStr }
    );
  }

  const trimmed = dateStr.trim();
  const match = ISO_DATE_REGEX.exec(trimmed);
  if (!match) {
    throw new InvalidDateRangeError(
      `Geçersiz tarih biçimi: "${trimmed}". Beklenen biçim: YYYY-AA-GG.`,
      { provided: trimmed }
    );
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const utcMs = Date.UTC(year, month - 1, day);
  const date = new Date(utcMs);

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new InvalidDateRangeError(
      `Takvimde geçerli olmayan tarih: "${trimmed}".`,
      { provided: trimmed }
    );
  }

  return { value: trimmed, utcMs };
}

export function toUtcDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export class DateRange {
  public readonly checkIn: string;
  public readonly checkOut: string;
  private readonly _nights: number;

  private constructor(checkIn: string, checkOut: string, nights: number) {
    this.checkIn = checkIn;
    this.checkOut = checkOut;
    this._nights = nights;
    Object.freeze(this);
  }

  public static create(checkIn: string, checkOut: string): DateRange {
    const start = parseStrictUtcDate(checkIn);
    const end = parseStrictUtcDate(checkOut);

    const diffNights = Math.round((end.utcMs - start.utcMs) / MS_PER_DAY);
    if (diffNights < 1) {
      throw new InvalidDateRangeError(
        'Çıkış tarihi giriş tarihinden sonra olmalıdır (en az 1 gece konaklama gereklidir).',
        { checkIn: start.value, checkOut: end.value }
      );
    }

    if (diffNights > MAX_STAY_NIGHTS) {
      throw new MaxStayExceededError(
        `Maksimum konaklama süresi ${MAX_STAY_NIGHTS} gecedir. Seçilen süre: ${diffNights} gece.`,
        { nights: diffNights, maxNights: MAX_STAY_NIGHTS }
      );
    }

    return new DateRange(start.value, end.value, diffNights);
  }

  public nights(): number {
    return this._nights;
  }

  /**
   * Half-open interval overlap check: [checkIn, checkOut)
   * Same-day checkout and next guest's check-in (e.g. 10..12 and 12..14) do NOT overlap.
   */
  public overlapsWith(other: DateRange): boolean {
    return this.checkIn < other.checkOut && other.checkIn < this.checkOut;
  }

  public isCheckInInPast(now: Date): boolean {
    const todayUtc = toUtcDateString(now);
    return this.checkIn < todayUtc;
  }

  /**
   * Standard hotel check-in timestamp: checkIn date at 14:00:00.000Z
   */
  public checkInDateTimeUtc(): Date {
    return new Date(`${this.checkIn}T14:00:00.000Z`);
  }

  public equals(other: DateRange): boolean {
    return this.checkIn === other.checkIn && this.checkOut === other.checkOut;
  }
}
