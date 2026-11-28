import { describe, expect, it, vi } from 'vitest';
import {
  DateRange,
  GuestInfo,
  Money,
  Reservation,
  Room,
  RoomNotAvailableError,
  RoomNotFoundError
} from '../../src/domain';
import {
  DEFAULT_ROOMS_SEED,
  PgClientLike,
  PgPoolLike,
  PostgresDatabase,
  PostgresNotificationRepository,
  PostgresReservationRepository,
  PostgresRoomRepository,
  buildPoolConfig,
  shouldEnablePostgresSsl
} from '../../src/infrastructure';

function createMockPool() {
  const clientQuery = vi.fn();
  const clientRelease = vi.fn();
  const mockClient: PgClientLike = {
    query: clientQuery,
    release: clientRelease
  };

  const poolQuery = vi.fn();
  const poolConnect = vi.fn().mockResolvedValue(mockClient);
  const poolEnd = vi.fn().mockResolvedValue(undefined);

  const mockPool: PgPoolLike = {
    query: poolQuery,
    connect: poolConnect,
    end: poolEnd
  };

  return { mockPool, poolQuery, poolConnect, poolEnd, clientQuery, clientRelease };
}

function sampleReservation(): Reservation {
  const room = Room.create({
    id: 'room-101',
    roomNumber: '101',
    name: 'Standart Şehir Manzaralı',
    type: 'STANDARD',
    capacity: 2,
    pricePerNight: Money.create(1800, 'TRY'),
    amenities: ['Wi-Fi']
  });

  return Reservation.create({
    id: 'res-pg-1',
    room,
    guest: GuestInfo.create({
      fullName: 'Deniz Kaya',
      email: 'deniz@example.com',
      phone: '+90 532 100 20 30'
    }),
    dateRange: DateRange.create('2026-10-10', '2026-10-13'),
    guestCount: 2,
    now: new Date('2026-10-01T10:00:00.000Z')
  });
}

describe('PostgreSQL Infrastructure Layer', () => {
  describe('SSL & Pool Configuration for Render', () => {
    it('enables SSL with rejectUnauthorized: false in production or Render URLs', () => {
      expect(
        shouldEnablePostgresSsl('postgres://user:pass@dpg-abc.frankfurt-postgres.render.com/db', {
          NODE_ENV: 'development'
        })
      ).toBe(true);

      expect(
        shouldEnablePostgresSsl('postgres://user:pass@localhost:5432/db', {
          NODE_ENV: 'production'
        })
      ).toBe(true);

      expect(
        shouldEnablePostgresSsl('postgres://user:pass@localhost:5432/db', {
          NODE_ENV: 'development',
          PGSSLMODE: 'require'
        })
      ).toBe(true);

      expect(
        shouldEnablePostgresSsl('postgres://user:pass@localhost:5432/db', {
          NODE_ENV: 'development'
        })
      ).toBe(false);

      const prodConfig = buildPoolConfig('postgres://u:p@host/db', {
        NODE_ENV: 'production'
      });
      expect(prodConfig.ssl).toEqual({ rejectUnauthorized: false });
    });
  });

  describe('PostgresDatabase initialization & idempotent seeding', () => {
    it('executes schema.sql and seeds all 5 default rooms when rooms table is empty', async () => {
      const { mockPool, poolQuery } = createMockPool();
      poolQuery
        .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // schema.sql
        .mockResolvedValueOnce({ rows: [{ count: 0 }], rowCount: 1 }) // COUNT
        .mockResolvedValue({ rows: [], rowCount: 1 }); // INSERT seeds

      const db = new PostgresDatabase(mockPool);
      await db.initialize();

      // First query is schema.sql containing all 3 tables & constraints
      const schemaSqlArg = String(poolQuery.mock.calls[0][0]);
      expect(schemaSqlArg).toContain('CREATE TABLE IF NOT EXISTS rooms');
      expect(schemaSqlArg).toContain('CREATE TABLE IF NOT EXISTS reservations');
      expect(schemaSqlArg).toContain('CREATE TABLE IF NOT EXISTS notifications');
      expect(schemaSqlArg).toContain('CHECK (check_out > check_in)');

      // 1 schema + 1 count + 5 room seed inserts = 7 calls
      expect(poolQuery).toHaveBeenCalledTimes(2 + DEFAULT_ROOMS_SEED.length);
      expect(String(poolQuery.mock.calls[2][0])).toContain(
        'INSERT INTO rooms'
      );
      expect(poolQuery.mock.calls[2][1]?.[0]).toBe('room-101');
    });

    it('skips room seeding when rooms already exist', async () => {
      const { mockPool, poolQuery } = createMockPool();
      poolQuery
        .mockResolvedValueOnce({ rows: [], rowCount: 0 })
        .mockResolvedValueOnce({ rows: [{ count: 5 }], rowCount: 1 });

      const db = new PostgresDatabase(mockPool);
      await db.initialize();

      expect(poolQuery).toHaveBeenCalledTimes(2);
    });
  });

  describe('PostgresRoomRepository', () => {
    it('queries all rooms ordered by room_number and maps Money/amenities cleanly', async () => {
      const { mockPool, poolQuery } = createMockPool();
      poolQuery.mockResolvedValueOnce({
        rows: [
          {
            id: 'room-101',
            room_number: '101',
            name: 'Standart Şehir Manzaralı',
            type: 'STANDARD',
            capacity: 2,
            price_per_night: '1800.00',
            currency: 'TRY',
            amenities: ['Wi-Fi', 'Klima']
          }
        ],
        rowCount: 1
      });

      const repo = new PostgresRoomRepository(mockPool);
      const rooms = await repo.findAll();

      expect(String(poolQuery.mock.calls[0][0])).toContain(
        'ORDER BY room_number ASC'
      );
      expect(rooms).toHaveLength(1);
      expect(rooms[0].pricePerNight.amount).toBe(1800);
      expect(rooms[0].amenities).toEqual(['Wi-Fi', 'Klima']);
    });

    it('returns null when findById finds no room', async () => {
      const { mockPool, poolQuery } = createMockPool();
      poolQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });

      const repo = new PostgresRoomRepository(mockPool);
      const room = await repo.findById('room-999');

      expect(room).toBeNull();
      expect(poolQuery.mock.calls[0][1]).toEqual(['room-999']);
    });
  });

  describe('PostgresReservationRepository', () => {
    it('uses transaction with SELECT FOR UPDATE room lock and inserts when available', async () => {
      const { mockPool, clientQuery, clientRelease } = createMockPool();
      clientQuery
        .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // BEGIN
        .mockResolvedValueOnce({ rows: [{ id: 'room-101' }], rowCount: 1 }) // SELECT FOR UPDATE
        .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // overlap check
        .mockResolvedValueOnce({ rows: [], rowCount: 1 }) // INSERT
        .mockResolvedValueOnce({ rows: [], rowCount: 0 }); // COMMIT

      const repo = new PostgresReservationRepository(mockPool);
      const reservation = sampleReservation();

      await repo.createIfAvailable(reservation);

      expect(clientQuery.mock.calls[0][0]).toBe('BEGIN');
      expect(String(clientQuery.mock.calls[1][0])).toContain(
        'SELECT id FROM rooms WHERE id = $1 FOR UPDATE'
      );
      expect(String(clientQuery.mock.calls[2][0])).toContain(
        "status = 'CONFIRMED'"
      );
      expect(String(clientQuery.mock.calls[2][0])).toContain(
        'check_in < $3::date'
      );
      expect(String(clientQuery.mock.calls[3][0])).toContain(
        'INSERT INTO reservations'
      );
      expect(clientQuery.mock.calls[4][0]).toBe('COMMIT');
      expect(clientRelease).toHaveBeenCalledTimes(1);
    });

    it('rolls back and throws RoomNotAvailableError when overlap conflict is detected', async () => {
      const { mockPool, clientQuery, clientRelease } = createMockPool();
      clientQuery
        .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // BEGIN
        .mockResolvedValueOnce({ rows: [{ id: 'room-101' }], rowCount: 1 }) // FOR UPDATE
        .mockResolvedValueOnce({ rows: [{ id: 'existing-res' }], rowCount: 1 }) // conflict!
        .mockResolvedValueOnce({ rows: [], rowCount: 0 }); // ROLLBACK

      const repo = new PostgresReservationRepository(mockPool);
      await expect(
        repo.createIfAvailable(sampleReservation())
      ).rejects.toThrow(RoomNotAvailableError);

      const executedSql = clientQuery.mock.calls.map((c) => String(c[0]));
      expect(executedSql).toContain('ROLLBACK');
      expect(executedSql.some((sql) => sql.includes('INSERT INTO'))).toBe(
        false
      );
      expect(clientRelease).toHaveBeenCalledTimes(1);
    });

    it('rolls back and throws RoomNotFoundError if room lock returns 0 rows', async () => {
      const { mockPool, clientQuery, clientRelease } = createMockPool();
      clientQuery
        .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // BEGIN
        .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // room missing
        .mockResolvedValueOnce({ rows: [], rowCount: 0 }); // ROLLBACK

      const repo = new PostgresReservationRepository(mockPool);
      await expect(
        repo.createIfAvailable(sampleReservation())
      ).rejects.toThrow(RoomNotFoundError);

      expect(clientQuery.mock.calls.map((c) => c[0])).toContain('ROLLBACK');
      expect(clientRelease).toHaveBeenCalledTimes(1);
    });

    it('queries reservations with optional status filter and updates cancellation state', async () => {
      const { mockPool, poolQuery } = createMockPool();
      poolQuery
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'res-pg-1',
              room_id: 'room-101',
              room_number: '101',
              room_name: 'Standart Şehir Manzaralı',
              room_type: 'STANDARD',
              guest_name: 'Deniz Kaya',
              guest_email: 'deniz@example.com',
              guest_phone: '+90 532 100 20 30',
              check_in: '2026-10-10',
              check_out: '2026-10-13',
              guest_count: 2,
              total_price: '5400.00',
              currency: 'TRY',
              status: 'CONFIRMED',
              created_at: '2026-10-01T10:00:00.000Z',
              cancelled_at: null
            }
          ],
          rowCount: 1
        })
        .mockResolvedValueOnce({ rows: [], rowCount: 1 });

      const repo = new PostgresReservationRepository(mockPool);
      const confirmed = await repo.findAll({ status: 'CONFIRMED' });

      expect(String(poolQuery.mock.calls[0][0])).toContain(
        'WHERE status = $1'
      );
      expect(confirmed).toHaveLength(1);
      expect(confirmed[0].totalPrice.amount).toBe(5400);
      expect(confirmed[0].dateRange.nights()).toBe(3);

      confirmed[0].cancel(new Date('2026-10-05T10:00:00.000Z'));
      await repo.update(confirmed[0]);

      expect(String(poolQuery.mock.calls[1][0])).toContain(
        'UPDATE reservations'
      );
      expect(poolQuery.mock.calls[1][1]).toEqual([
        'res-pg-1',
        'CANCELLED',
        '2026-10-05T10:00:00.000Z'
      ]);
    });
  });

  describe('PostgresNotificationRepository', () => {
    it('saves and fetches notifications ordered by sent_at DESC', async () => {
      const { mockPool, poolQuery } = createMockPool();
      poolQuery
        .mockResolvedValueOnce({ rows: [], rowCount: 1 })
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'notif-1',
              event_name: 'ReservationCreated',
              reservation_id: 'res-pg-1',
              recipient_email: 'deniz@example.com',
              subject: 'Rezervasyon Onayı',
              body: 'Merhaba',
              sent_at: '2026-10-01T10:00:00.000Z',
              channel: 'EMAIL_SIMULATION'
            }
          ],
          rowCount: 1
        });

      const repo = new PostgresNotificationRepository(mockPool);
      await repo.save({
        id: 'notif-1',
        eventName: 'ReservationCreated',
        reservationId: 'res-pg-1',
        recipientEmail: 'deniz@example.com',
        subject: 'Rezervasyon Onayı',
        body: 'Merhaba',
        sentAt: '2026-10-01T10:00:00.000Z',
        channel: 'EMAIL_SIMULATION'
      });

      const list = await repo.findAll();
      expect(String(poolQuery.mock.calls[0][0])).toContain(
        'INSERT INTO notifications'
      );
      expect(String(poolQuery.mock.calls[1][0])).toContain(
        'ORDER BY sent_at DESC'
      );
      expect(list).toHaveLength(1);
      expect(list[0].channel).toBe('EMAIL_SIMULATION');
    });
  });
});
