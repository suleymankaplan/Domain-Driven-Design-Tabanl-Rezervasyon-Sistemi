import { describe, expect, it } from 'vitest';
import { createInMemoryContainer } from '../../src/container';
import {
  IClock,
  InvalidDateRangeError,
  RoomNotAvailableError
} from '../../src/domain';

class FakeClock implements IClock {
  private current: Date;

  constructor(isoDate: string) {
    this.current = new Date(isoDate);
  }

  public now(): Date {
    return new Date(this.current.getTime());
  }

  public set(isoDate: string): void {
    this.current = new Date(isoDate);
  }
}

describe('Application Use Cases & Domain Event Notification Flow', () => {
  it('dispatches ReservationCreated and ReservationCancelled events to SimulatedEmailNotificationService', async () => {
    const clock = new FakeClock('2026-09-01T10:00:00.000Z');
    const container = createInMemoryContainer({ clock, silentLogs: true });

    const created = await container.useCases.createReservation.execute({
      roomId: 'room-201',
      guestName: 'Elif Yılmaz',
      guestEmail: 'ELIF@Example.com',
      guestPhone: '+90 555 222 33 44',
      checkIn: '2026-09-10',
      checkOut: '2026-09-13',
      guestCount: 2
    });

    // 2026-09-10..13: September spring (+15%) + 2/3 weekend nights (+10%) = +25% -> 3625 * 3 = 10875
    expect(created.totalPrice).toBe(10875);
    expect(created.nights).toBe(3);
    expect(created.guestEmail).toBe('elif@example.com');

    let notifications = await container.useCases.listNotifications.execute();
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      eventName: 'ReservationCreated',
      reservationId: created.id,
      recipientEmail: 'elif@example.com',
      channel: 'EMAIL_SIMULATION'
    });
    expect(notifications[0].subject).toContain('201');
    expect(notifications[0].body).toContain('Elif Yılmaz');

    clock.set('2026-09-05T12:00:00.000Z');
    const cancelled = await container.useCases.cancelReservation.execute({
      id: created.id,
      reason: 'Toplantı ertelendi'
    });
    expect(cancelled.status).toBe('CANCELLED');

    notifications = await container.useCases.listNotifications.execute();
    expect(notifications).toHaveLength(2);
    // Newest first
    expect(notifications[0]).toMatchObject({
      eventName: 'ReservationCancelled',
      reservationId: created.id,
      recipientEmail: 'elif@example.com',
      channel: 'EMAIL_SIMULATION'
    });
    expect(notifications[0].body).toContain('Toplantı ertelendi');
  });

  it('does not emit notifications when reservation creation fails on overlap', async () => {
    const clock = new FakeClock('2026-09-01T10:00:00.000Z');
    const container = createInMemoryContainer({ clock, silentLogs: true });

    await container.useCases.createReservation.execute({
      roomId: 'room-101',
      guestName: 'Birinci Misafir',
      guestEmail: 'first@example.com',
      guestPhone: '05321112233',
      checkIn: '2026-09-10',
      checkOut: '2026-09-13',
      guestCount: 2
    });

    await expect(
      container.useCases.createReservation.execute({
        roomId: 'room-101',
        guestName: 'İkinci Misafir',
        guestEmail: 'second@example.com',
        guestPhone: '05329998877',
        checkIn: '2026-09-12',
        checkOut: '2026-09-15',
        guestCount: 1
      })
    ).rejects.toThrow(RoomNotAvailableError);

    const notifications = await container.useCases.listNotifications.execute();
    expect(notifications).toHaveLength(1);
    expect(notifications[0].recipientEmail).toBe('first@example.com');
  });

  it('computes room availability accurately for overlapping, adjacent, and cancelled stays', async () => {
    const clock = new FakeClock('2026-09-01T10:00:00.000Z');
    const container = createInMemoryContainer({ clock, silentLogs: true });

    const created = await container.useCases.createReservation.execute({
      roomId: 'room-301',
      guestName: 'Can Aydın',
      guestEmail: 'can@example.com',
      guestPhone: '05334445566',
      checkIn: '2026-09-15',
      checkOut: '2026-09-18',
      guestCount: 4
    });

    const overlappingRooms = await container.useCases.listRooms.execute({
      checkIn: '2026-09-16',
      checkOut: '2026-09-19'
    });
    expect(
      overlappingRooms.find((r) => r.id === 'room-301')?.available
    ).toBe(false);
    expect(
      overlappingRooms.find((r) => r.id === 'room-101')?.available
    ).toBe(true);

    // Adjacent checkout == checkIn -> available!
    const adjacentRooms = await container.useCases.listRooms.execute({
      checkIn: '2026-09-18',
      checkOut: '2026-09-20'
    });
    expect(adjacentRooms.find((r) => r.id === 'room-301')?.available).toBe(
      true
    );

    // Cancel frees room
    await container.useCases.cancelReservation.execute({ id: created.id });
    const freedRooms = await container.useCases.listRooms.execute({
      checkIn: '2026-09-16',
      checkOut: '2026-09-19'
    });
    expect(freedRooms.find((r) => r.id === 'room-301')?.available).toBe(true);

    // Partial query params rejected
    await expect(
      container.useCases.listRooms.execute({ checkIn: '2026-09-16' })
    ).rejects.toThrow(InvalidDateRangeError);
  });

  it('recomputes room and reservation prices dynamically when occupancy or demand level changes', async () => {
    const clock = new FakeClock('2026-10-01T10:00:00.000Z');
    const container = createInMemoryContainer({ clock, silentLogs: true });

    // Neutral October weekday stay (Tue-Thu), 0% occupancy, NORMAL demand -> base price 1800
    const initialRooms = await container.useCases.listRooms.execute({
      checkIn: '2026-10-13',
      checkOut: '2026-10-15'
    });
    const room101Before = initialRooms.find((r) => r.id === 'room-101')!;
    expect(room101Before.pricePerNight).toBe(1800);
    expect(room101Before.basePricePerNight).toBe(1800);
    expect(room101Before.pricing?.multiplier).toBe(1);

    // Book 2 rooms -> 40% occupancy (+10% occupancy surge)
    await container.useCases.createReservation.execute({
      roomId: 'room-102',
      guestName: 'Misafir A',
      guestEmail: 'a@example.com',
      guestPhone: '05321111111',
      checkIn: '2026-10-13',
      checkOut: '2026-10-15',
      guestCount: 2
    });
    await container.useCases.createReservation.execute({
      roomId: 'room-201',
      guestName: 'Misafir B',
      guestEmail: 'b@example.com',
      guestPhone: '05322222222',
      checkIn: '2026-10-13',
      checkOut: '2026-10-15',
      guestCount: 2
    });

    const afterBookings = await container.useCases.listRooms.execute({
      checkIn: '2026-10-13',
      checkOut: '2026-10-15'
    });
    expect(afterBookings.find((r) => r.id === 'room-101')?.pricePerNight).toBe(
      1980
    );

    // Reception raises demand level to PEAK (+40%) -> total +50% (1800 * 1.5 = 2700/night)
    container.useCases.manageDemandLevel.set('PEAK');
    const createdAtPeak = await container.useCases.createReservation.execute({
      roomId: 'room-101',
      guestName: 'Misafir C',
      guestEmail: 'c@example.com',
      guestPhone: '05323333333',
      checkIn: '2026-10-13',
      checkOut: '2026-10-15',
      guestCount: 2
    });
    expect(createdAtPeak.totalPrice).toBe(2700 * 2);
  });
});
