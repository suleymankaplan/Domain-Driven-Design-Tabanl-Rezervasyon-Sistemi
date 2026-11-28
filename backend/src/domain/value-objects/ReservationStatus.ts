export type ReservationStatus = 'CONFIRMED' | 'CANCELLED';

export const RESERVATION_STATUSES: readonly ReservationStatus[] = [
  'CONFIRMED',
  'CANCELLED'
] as const;

export function isReservationStatus(value: string): value is ReservationStatus {
  return (RESERVATION_STATUSES as readonly string[]).includes(value);
}
