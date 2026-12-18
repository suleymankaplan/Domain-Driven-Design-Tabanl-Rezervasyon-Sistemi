import {
  DateRange,
  GuestInfo,
  IReservationRepository,
  Money,
  Reservation,
  ReservationFilter,
  ReservationStatus,
  RoomNotAvailableError,
  RoomNotFoundError,
  RoomType
} from '../../../domain';
import { PgPoolLike } from './PostgresDatabase';

interface ReservationRow {
  owner_id: string | null;
  id: string;
  room_id: string;
  room_number: string;
  room_name: string;
  room_type: RoomType;
  guest_name: string;
  guest_email: string;
  guest_phone: string;
  check_in: string | Date;
  check_out: string | Date;
  guest_count: number;
  total_price: string | number;
  currency: 'TRY';
  status: ReservationStatus;
  created_at: string | Date;
  cancelled_at: string | Date | null;
}

const SELECT_RESERVATION_COLUMNS = `
  id, owner_id,
  room_id,
  room_number,
  room_name,
  room_type,
  guest_name,
  guest_email,
  guest_phone,
  TO_CHAR(check_in, 'YYYY-MM-DD') AS check_in,
  TO_CHAR(check_out, 'YYYY-MM-DD') AS check_out,
  guest_count,
  total_price,
  currency,
  status,
  created_at,
  cancelled_at
`;

function toIsoDateOnly(value: string | Date): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return String(value).slice(0, 10);
}

function mapReservationRow(row: ReservationRow): Reservation {
  return Reservation.reconstitute({
    id: row.id,
    ownerId: row.owner_id ?? undefined,
    roomId: row.room_id,
    roomNumber: row.room_number,
    roomName: row.room_name,
    roomType: row.room_type,
    guest: GuestInfo.create({
      fullName: row.guest_name,
      email: row.guest_email,
      phone: row.guest_phone
    }),
    dateRange: DateRange.create(
      toIsoDateOnly(row.check_in),
      toIsoDateOnly(row.check_out)
    ),
    guestCount: Number(row.guest_count),
    totalPrice: Money.create(Number(row.total_price), row.currency),
    status: row.status,
    createdAt: new Date(row.created_at),
    cancelledAt: row.cancelled_at ? new Date(row.cancelled_at) : null
  });
}

export class PostgresReservationRepository implements IReservationRepository {
  constructor(private readonly pool: PgPoolLike) {}

  public async findAll(filter?: ReservationFilter): Promise<Reservation[]> {
    if (filter?.status) {
      const result = await this.pool.query<ReservationRow>(
        `SELECT ${SELECT_RESERVATION_COLUMNS}
         FROM reservations
         WHERE status = $1
         ORDER BY created_at DESC`,
        [filter.status]
      );
      return result.rows.map(mapReservationRow);
    }

    const result = await this.pool.query<ReservationRow>(
      `SELECT ${SELECT_RESERVATION_COLUMNS}
       FROM reservations
       ORDER BY created_at DESC`
    );
    return result.rows.map(mapReservationRow);
  }

  public async findById(id: string): Promise<Reservation | null> {
    const result = await this.pool.query<ReservationRow>(
      `SELECT ${SELECT_RESERVATION_COLUMNS}
       FROM reservations
       WHERE id = $1
       LIMIT 1`,
      [id]
    );
    const row = result.rows[0];
    return row ? mapReservationRow(row) : null;
  }

  public async findConfirmedOverlapping(
    roomId: string,
    dateRange: DateRange
  ): Promise<Reservation[]> {
    const result = await this.pool.query<ReservationRow>(
      `SELECT ${SELECT_RESERVATION_COLUMNS}
       FROM reservations
       WHERE room_id = $1
         AND status = 'CONFIRMED'
         AND check_in < $3::date
         AND check_out > $2::date
       ORDER BY check_in ASC`,
      [roomId, dateRange.checkIn, dateRange.checkOut]
    );
    return result.rows.map(mapReservationRow);
  }

  public async findAllConfirmedOverlapping(
    dateRange: DateRange
  ): Promise<Reservation[]> {
    const result = await this.pool.query<ReservationRow>(
      `SELECT ${SELECT_RESERVATION_COLUMNS}
       FROM reservations
       WHERE status = 'CONFIRMED'
         AND check_in < $2::date
         AND check_out > $1::date`,
      [dateRange.checkIn, dateRange.checkOut]
    );
    return result.rows.map(mapReservationRow);
  }

  /**
   * Acquires a row-level lock on the target room inside a PostgreSQL transaction
   * to prevent race-condition double-booking under concurrent requests.
   */
  public async createIfAvailable(reservation: Reservation): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const roomLock = await client.query<{ id: string }>(
        'SELECT id FROM rooms WHERE id = $1 FOR UPDATE',
        [reservation.roomId]
      );

      if (roomLock.rows.length === 0) {
        throw new RoomNotFoundError(reservation.roomId);
      }

      const conflictResult = await client.query<{ id: string }>(
        `SELECT id
         FROM reservations
         WHERE room_id = $1
           AND status = 'CONFIRMED'
           AND check_in < $3::date
           AND check_out > $2::date
         LIMIT 1`,
        [
          reservation.roomId,
          reservation.dateRange.checkIn,
          reservation.dateRange.checkOut
        ]
      );

      if (conflictResult.rows.length > 0) {
        throw new RoomNotAvailableError(
          `Oda ${reservation.roomNumber}, ${reservation.dateRange.checkIn} - ${reservation.dateRange.checkOut} tarihleri arasında başka bir aktif rezervasyonla çakışıyor.`,
          {
            roomId: reservation.roomId,
            roomNumber: reservation.roomNumber,
            checkIn: reservation.dateRange.checkIn,
            checkOut: reservation.dateRange.checkOut,
            conflictingReservationId: conflictResult.rows[0].id
          }
        );
      }

      await client.query(
        `INSERT INTO reservations (
           id, room_id, room_number, room_name, room_type,
           guest_name, guest_email, guest_phone,
           check_in, check_out, guest_count,
           total_price, currency, status, created_at, cancelled_at, owner_id
         ) VALUES (
           $1, $2, $3, $4, $5,
           $6, $7, $8,
           $9::date, $10::date, $11,
           $12, $13, $14, $15, $16, $17
         )`,
        [
          reservation.id,
          reservation.roomId,
          reservation.roomNumber,
          reservation.roomName,
          reservation.roomType,
          reservation.guest.fullName,
          reservation.guest.email.value,
          reservation.guest.phone,
          reservation.dateRange.checkIn,
          reservation.dateRange.checkOut,
          reservation.guestCount,
          reservation.totalPrice.amount,
          reservation.totalPrice.currency,
          reservation.status,
          reservation.createdAt.toISOString(),
          reservation.cancelledAt ? reservation.cancelledAt.toISOString() : null,
          reservation.ownerId ?? null
        ]
      );

      await client.query('COMMIT');
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Ignore rollback failure so the original domain or DB error propagates.
      }
      throw error;
    } finally {
      client.release();
    }
  }

  public async update(reservation: Reservation): Promise<void> {
    await this.pool.query(
      `UPDATE reservations
       SET status = $2,
           cancelled_at = $3
       WHERE id = $1`,
      [
        reservation.id,
        reservation.status,
        reservation.cancelledAt ? reservation.cancelledAt.toISOString() : null
      ]
    );
  }
}
