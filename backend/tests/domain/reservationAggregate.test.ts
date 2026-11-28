import { describe, expect, it } from 'vitest';
import {
  AlreadyCancelledError,
  CancellationDeadlinePassedError,
  CapacityExceededError,
  DateRange,
  GuestInfo,
  InvalidGuestCountError,
  Money,
  PastDateNotAllowedError,
  Reservation,
  ReservationCancelledEvent,
  ReservationCreatedEvent,
  Room
} from '../../src/domain';

function buildStandardRoom(): Room {
  return Room.create({
    id: 'room-101',
    roomNumber: '101',
    name: 'Standart Şehir Manzaralı',
    type: 'STANDARD',
    capacity: 2,
    pricePerNight: Money.create(1800, 'TRY'),
    amenities: ['Wi-Fi', 'Klima']
  });
}

function buildGuest(): GuestInfo {
  return GuestInfo.create({
    fullName: 'Zeynep Arslan',
    email: 'zeynep@example.com',
    phone: '+90 532 111 22 33'
  });
}

describe('Reservation Aggregate Root', () => {
  it('creates confirmed reservation, auto-calculates totalPrice, and records ReservationCreatedEvent', () => {
    const room = buildStandardRoom();
    const guest = buildGuest();
    const dateRange = DateRange.create('2026-08-10', '2026-08-14'); // 4 nights
    const now = new Date('2026-08-01T10:00:00.000Z');

    const reservation = Reservation.create({
      id: 'res-001',
      room,
      guest,
      dateRange,
      guestCount: 2,
      now
    });

    expect(reservation.status).toBe('CONFIRMED');
    expect(reservation.totalPrice.amount).toBe(7200);
    expect(reservation.totalPrice.currency).toBe('TRY');
    expect(reservation.cancelledAt).toBeNull();

    const events = reservation.pullDomainEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toBeInstanceOf(ReservationCreatedEvent);
    expect(events[0].eventName).toBe('ReservationCreated');
    expect((events[0] as ReservationCreatedEvent).payload).toMatchObject({
      reservationId: 'res-001',
      roomId: 'room-101',
      nights: 4,
      totalPrice: 7200,
      guestEmail: 'zeynep@example.com'
    });

    // Pulling again returns empty list
    expect(reservation.pullDomainEvents()).toHaveLength(0);
  });

  it('rejects past checkIn date with PAST_DATE_NOT_ALLOWED', () => {
    const now = new Date('2026-08-10T08:00:00.000Z');
    const pastRange = DateRange.create('2026-08-09', '2026-08-11');

    expect(() =>
      Reservation.create({
        id: 'res-past',
        room: buildStandardRoom(),
        guest: buildGuest(),
        dateRange: pastRange,
        guestCount: 1,
        now
      })
    ).toThrow(PastDateNotAllowedError);
  });

  it('rejects invalid guest count (<1 or non-integer) with INVALID_GUEST_COUNT', () => {
    const now = new Date('2026-08-01T10:00:00.000Z');
    const dateRange = DateRange.create('2026-08-10', '2026-08-12');

    for (const invalidCount of [0, -1, 1.5, Number.NaN]) {
      expect(() =>
        Reservation.create({
          id: 'res-bad-count',
          room: buildStandardRoom(),
          guest: buildGuest(),
          dateRange,
          guestCount: invalidCount,
          now
        })
      ).toThrow(InvalidGuestCountError);
    }
  });

  it('rejects guestCount exceeding room capacity with CAPACITY_EXCEEDED', () => {
    const now = new Date('2026-08-01T10:00:00.000Z');
    const dateRange = DateRange.create('2026-08-10', '2026-08-12');

    expect(() =>
      Reservation.create({
        id: 'res-cap',
        room: buildStandardRoom(), // capacity 2
        guest: buildGuest(),
        dateRange,
        guestCount: 3,
        now
      })
    ).toThrow(CapacityExceededError);
  });

  it('allows cancellation at exactly 24 hours before checkIn 14:00 UTC and records ReservationCancelledEvent', () => {
    const reservation = Reservation.create({
      id: 'res-cancel-ok',
      room: buildStandardRoom(),
      guest: buildGuest(),
      dateRange: DateRange.create('2026-08-10', '2026-08-12'),
      guestCount: 2,
      now: new Date('2026-08-01T10:00:00.000Z')
    });
    reservation.pullDomainEvents(); // clear created event

    // Exact 24h boundary before 2026-08-10T14:00:00.000Z
    const exactBoundaryNow = new Date('2026-08-09T14:00:00.000Z');
    reservation.cancel(exactBoundaryNow, 'Seyahat planı değişti');

    expect(reservation.status).toBe('CANCELLED');
    expect(reservation.cancelledAt?.toISOString()).toBe(
      '2026-08-09T14:00:00.000Z'
    );

    const events = reservation.pullDomainEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toBeInstanceOf(ReservationCancelledEvent);
    expect(events[0].eventName).toBe('ReservationCancelled');
    expect((events[0] as ReservationCancelledEvent).payload.reason).toBe(
      'Seyahat planı değişti'
    );
  });

  it('rejects cancellation when less than 24 hours remain before checkIn 14:00 UTC', () => {
    const reservation = Reservation.create({
      id: 'res-cancel-late',
      room: buildStandardRoom(),
      guest: buildGuest(),
      dateRange: DateRange.create('2026-08-10', '2026-08-12'),
      guestCount: 1,
      now: new Date('2026-08-01T10:00:00.000Z')
    });

    // 1 second past the 24h deadline (23h 59m 59s remaining)
    const tooLateNow = new Date('2026-08-09T14:00:01.000Z');
    expect(() => reservation.cancel(tooLateNow)).toThrow(
      CancellationDeadlinePassedError
    );
    expect(reservation.status).toBe('CONFIRMED');
  });

  it('rejects cancelling an already cancelled reservation with ALREADY_CANCELLED', () => {
    const reservation = Reservation.create({
      id: 'res-double-cancel',
      room: buildStandardRoom(),
      guest: buildGuest(),
      dateRange: DateRange.create('2026-08-10', '2026-08-12'),
      guestCount: 1,
      now: new Date('2026-08-01T10:00:00.000Z')
    });

    reservation.cancel(new Date('2026-08-05T10:00:00.000Z'));
    expect(() =>
      reservation.cancel(new Date('2026-08-06T10:00:00.000Z'))
    ).toThrow(AlreadyCancelledError);
  });
});
