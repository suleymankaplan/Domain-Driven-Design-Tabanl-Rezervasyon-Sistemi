import { IRoomRepository, Money, Room, RoomType } from '../../../domain';
import { PgPoolLike } from './PostgresDatabase';

interface RoomRow {
  id: string;
  room_number: string;
  name: string;
  type: RoomType;
  capacity: number;
  price_per_night: string | number;
  currency: 'TRY';
  amenities: string[] | string;
}

function mapRoomRow(row: RoomRow): Room {
  const amenities = Array.isArray(row.amenities)
    ? row.amenities
    : (JSON.parse(row.amenities || '[]') as string[]);

  return Room.create({
    id: row.id,
    roomNumber: row.room_number,
    name: row.name,
    type: row.type,
    capacity: Number(row.capacity),
    pricePerNight: Money.create(Number(row.price_per_night), row.currency),
    amenities
  });
}

export class PostgresRoomRepository implements IRoomRepository {
  constructor(private readonly pool: PgPoolLike) {}

  public async findAll(): Promise<Room[]> {
    const result = await this.pool.query<RoomRow>(
      `SELECT id, room_number, name, type, capacity, price_per_night, currency, amenities
       FROM rooms
       ORDER BY room_number ASC`
    );
    return result.rows.map(mapRoomRow);
  }

  public async findById(id: string): Promise<Room | null> {
    const result = await this.pool.query<RoomRow>(
      `SELECT id, room_number, name, type, capacity, price_per_night, currency, amenities
       FROM rooms
       WHERE id = $1
       LIMIT 1`,
      [id]
    );
    const row = result.rows[0];
    return row ? mapRoomRow(row) : null;
  }
}
