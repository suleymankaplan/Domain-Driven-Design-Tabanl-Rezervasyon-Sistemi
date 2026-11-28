import type {
  DomainRuleSummary,
  ReservationStatus,
  RoomType,
} from '../types/api';

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  STANDARD: 'Standart',
  DELUXE: 'Deluxe',
  SUITE: 'Suit',
};

export const STATUS_LABELS: Record<ReservationStatus, string> = {
  CONFIRMED: 'Onaylı',
  CANCELLED: 'İptal Edildi',
};

export const EVENT_LABELS: Record<string, string> = {
  ReservationCreated: 'Rezervasyon Oluşturuldu',
  ReservationCancelled: 'Rezervasyon İptal Edildi',
};

export const DOMAIN_RULES: DomainRuleSummary[] = [
  {
    code: 'PAST_DATE_NOT_ALLOWED',
    title: 'Geçmiş Tarih Engeli',
    description: 'Giriş tarihi bugünden önceki bir tarih olamaz.',
    layer: 'Reservation Aggregate',
  },
  {
    code: 'INVALID_DATE_RANGE',
    title: 'Tarih Aralığı Tutarlılığı',
    description:
      'Çıkış tarihi giriş tarihinden sonra olmalıdır (en az 1 gece konaklama).',
    layer: 'DateRange Value Object',
  },
  {
    code: 'MAX_STAY_EXCEEDED',
    title: 'Maksimum Konaklama Süresi',
    description: 'Tek rezervasyonda en fazla 30 gece konaklama yapılabilir.',
    layer: 'DateRange Value Object',
  },
  {
    code: 'ROOM_NOT_AVAILABLE',
    title: 'Çakışan Rezervasyon Engeli',
    description:
      'Aynı oda için tarih aralığı çakışan aktif rezervasyon yapılamaz; aynı gün çıkış/giriş serbesttir.',
    layer: 'Domain Invariant',
  },
  {
    code: 'CAPACITY_EXCEEDED',
    title: 'Oda Kapasitesi Sınırı',
    description:
      'Misafir sayısı seçilen odanın maksimum kişi kapasitesini aşamaz.',
    layer: 'Reservation Aggregate',
  },
  {
    code: 'CANCELLATION_DEADLINE_PASSED',
    title: '24 Saat İptal Kuralı',
    description:
      'Giriş saatine (giriş günü 14:00 UTC) 24 saatten az kala rezervasyon iptal edilemez.',
    layer: 'Reservation Aggregate',
  },
  {
    code: 'INVALID_EMAIL',
    title: 'Misafir & E-posta Doğrulaması',
    description:
      'Ad soyad (en az 2 karakter), geçerli e-posta ve en az 10 rakamlı telefon zorunludur.',
    layer: 'GuestInfo & Email VO',
  },
];

export function formatCurrency(amount: number, currency = 'TRY'): string {
  try {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString('tr-TR')} ${currency}`;
  }
}

export function formatDate(isoDate: string): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatDateTime(isoTimestamp: string | null): string {
  if (!isoTimestamp) return '—';
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function calculateNights(
  checkIn: string,
  checkOut: string
): number | null {
  const inMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(checkIn);
  const outMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(checkOut);
  if (!inMatch || !outMatch) return null;

  const startMs = Date.UTC(
    Number(inMatch[1]),
    Number(inMatch[2]) - 1,
    Number(inMatch[3])
  );
  const endMs = Date.UTC(
    Number(outMatch[1]),
    Number(outMatch[2]) - 1,
    Number(outMatch[3])
  );
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return null;
  const diffDays = Math.round((endMs - startMs) / (1000 * 60 * 60 * 24));
  return diffDays > 0 ? diffDays : null;
}

export function formatIsoDateOffset(daysFromToday: number): string {
  const now = new Date();
  const utc = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + daysFromToday
    )
  );
  return utc.toISOString().slice(0, 10);
}

export function getDefaultDateRange(): { checkIn: string; checkOut: string } {
  return {
    checkIn: formatIsoDateOffset(2),
    checkOut: formatIsoDateOffset(4),
  };
}
