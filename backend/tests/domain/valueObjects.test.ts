import { describe, expect, it } from 'vitest';
import {
  DateRange,
  Email,
  GuestInfo,
  InvalidDateRangeError,
  InvalidEmailError,
  InvalidGuestInfoError,
  MAX_STAY_NIGHTS,
  MaxStayExceededError,
  Money,
  isReservationStatus,
  isRoomType
} from '../../src/domain';

describe('Domain Value Objects', () => {
  describe('DateRange', () => {
    it('creates valid DateRange, calculates nights, and is immutable', () => {
      const range = DateRange.create('2026-07-10', '2026-07-13');
      expect(range.checkIn).toBe('2026-07-10');
      expect(range.checkOut).toBe('2026-07-13');
      expect(range.nights()).toBe(3);
      expect(Object.isFrozen(range)).toBe(true);
      expect(range.equals(DateRange.create('2026-07-10', '2026-07-13'))).toBe(
        true
      );
      expect(range.checkInDateTimeUtc().toISOString()).toBe(
        '2026-07-10T14:00:00.000Z'
      );
    });

    it('accepts valid leap year dates', () => {
      const range = DateRange.create('2028-02-28', '2028-03-01');
      expect(range.nights()).toBe(2);
    });

    it('rejects invalid formats and impossible calendar dates with INVALID_DATE_RANGE', () => {
      const invalidPairs: Array<[string, string]> = [
        ['2026/07/10', '2026-07-12'],
        ['', '2026-07-12'],
        ['2026-02-30', '2026-03-02'],
        ['2025-02-29', '2025-03-01'],
        ['2026-04-31', '2026-05-02'],
        ['2026-13-01', '2026-13-05']
      ];

      for (const [checkIn, checkOut] of invalidPairs) {
        expect(() => DateRange.create(checkIn, checkOut)).toThrow(
          InvalidDateRangeError
        );
      }
    });

    it('rejects checkOut equal to or earlier than checkIn', () => {
      expect(() => DateRange.create('2026-07-10', '2026-07-10')).toThrow(
        InvalidDateRangeError
      );
      expect(() => DateRange.create('2026-07-12', '2026-07-10')).toThrow(
        InvalidDateRangeError
      );
    });

    it('allows 30 nights and rejects 31 nights with MAX_STAY_EXCEEDED', () => {
      const maxAllowed = DateRange.create('2026-07-01', '2026-07-31');
      expect(maxAllowed.nights()).toBe(MAX_STAY_NIGHTS);

      expect(() => DateRange.create('2026-07-01', '2026-08-01')).toThrow(
        MaxStayExceededError
      );
    });

    it('checks overlap using half-open [checkIn, checkOut) so adjacent checkout/checkin is allowed', () => {
      const base = DateRange.create('2026-07-10', '2026-07-12');

      // Adjacent: checkout == next checkIn -> NOT overlapping
      expect(base.overlapsWith(DateRange.create('2026-07-12', '2026-07-14'))).toBe(
        false
      );
      expect(base.overlapsWith(DateRange.create('2026-07-08', '2026-07-10'))).toBe(
        false
      );

      // Overlapping cases
      expect(base.overlapsWith(DateRange.create('2026-07-10', '2026-07-12'))).toBe(
        true
      );
      expect(base.overlapsWith(DateRange.create('2026-07-11', '2026-07-14'))).toBe(
        true
      );
      expect(base.overlapsWith(DateRange.create('2026-07-09', '2026-07-11'))).toBe(
        true
      );
      expect(base.overlapsWith(DateRange.create('2026-07-09', '2026-07-15'))).toBe(
        true
      );
    });

    it('detects past checkIn dates relative to UTC clock date', () => {
      const now = new Date('2026-07-10T09:00:00.000Z');
      expect(
        DateRange.create('2026-07-09', '2026-07-11').isCheckInInPast(now)
      ).toBe(true);
      expect(
        DateRange.create('2026-07-10', '2026-07-12').isCheckInInPast(now)
      ).toBe(false);
      expect(
        DateRange.create('2026-07-11', '2026-07-13').isCheckInInPast(now)
      ).toBe(false);
    });
  });

  describe('Money', () => {
    it('rounds to 2 decimal places, multiplies cleanly, and supports equality', () => {
      const unit = Money.create(1800.126, 'TRY');
      expect(unit.amount).toBe(1800.13);
      expect(unit.currency).toBe('TRY');
      expect(Object.isFrozen(unit)).toBe(true);

      const total = Money.create(1950, 'TRY').multiply(3);
      expect(total.equals(Money.create(5850, 'TRY'))).toBe(true);
      expect(total.format()).toBe('5850.00 TRY');
    });

    it('rejects negative or non-finite values', () => {
      expect(() => Money.create(-10)).toThrow();
      expect(() => Money.create(Number.NaN)).toThrow();
      expect(() => Money.create(Number.POSITIVE_INFINITY)).toThrow();
      expect(() => Money.create(100).multiply(-1)).toThrow();
    });
  });

  describe('Email', () => {
    it('trims and lowercases valid email addresses', () => {
      const email = Email.create('  Ayse.Kaya@Example.COM ');
      expect(email.value).toBe('ayse.kaya@example.com');
      expect(email.equals(Email.create('ayse.kaya@example.com'))).toBe(true);
      expect(Object.isFrozen(email)).toBe(true);
    });

    it('rejects invalid email addresses with INVALID_EMAIL', () => {
      const invalid = ['', 'plain', 'user@domain', 'a..b@test.com', 'a b@c.com'];
      for (const value of invalid) {
        expect(() => Email.create(value)).toThrow(InvalidEmailError);
      }
    });
  });

  describe('GuestInfo', () => {
    it('validates and creates immutable GuestInfo', () => {
      const guest = GuestInfo.create({
        fullName: '  Mehmet Demir  ',
        email: 'Mehmet@Example.com',
        phone: '+90 (532) 123-45-67'
      });

      expect(guest.fullName).toBe('Mehmet Demir');
      expect(guest.email.value).toBe('mehmet@example.com');
      expect(guest.phone).toBe('+90 (532) 123-45-67');
      expect(Object.isFrozen(guest)).toBe(true);
    });

    it('rejects invalid name, email, or phone with exact domain errors', () => {
      expect(() =>
        GuestInfo.create({
          fullName: 'A',
          email: 'valid@example.com',
          phone: '05321234567'
        })
      ).toThrow(InvalidGuestInfoError);

      expect(() =>
        GuestInfo.create({
          fullName: 'Ali Veli',
          email: 'invalid-email',
          phone: '05321234567'
        })
      ).toThrow(InvalidEmailError);

      expect(() =>
        GuestInfo.create({
          fullName: 'Ali Veli',
          email: 'valid@example.com',
          phone: '123456789' // 9 digits -> too short
        })
      ).toThrow(InvalidGuestInfoError);

      expect(() =>
        GuestInfo.create({
          fullName: 'Ali Veli',
          email: 'valid@example.com',
          phone: '0532abc4567'
        })
      ).toThrow(InvalidGuestInfoError);
    });
  });

  describe('Enum guards', () => {
    it('validates RoomType and ReservationStatus values', () => {
      expect(isRoomType('STANDARD')).toBe(true);
      expect(isRoomType('DELUXE')).toBe(true);
      expect(isRoomType('SUITE')).toBe(true);
      expect(isRoomType('PENTHOUSE')).toBe(false);

      expect(isReservationStatus('CONFIRMED')).toBe(true);
      expect(isReservationStatus('CANCELLED')).toBe(true);
      expect(isReservationStatus('PENDING')).toBe(false);
    });
  });
});
