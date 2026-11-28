import { IRoomRepository, Room } from '../../../domain';
import { createDefaultRooms } from '../../seed/defaultRooms';

export class InMemoryRoomRepository implements IRoomRepository {
  private readonly rooms: Map<string, Room>;

  constructor(initialRooms: Room[] = createDefaultRooms()) {
    this.rooms = new Map(initialRooms.map((room) => [room.id, room]));
  }

  public async findAll(): Promise<Room[]> {
    return Array.from(this.rooms.values()).sort((a, b) =>
      a.roomNumber.localeCompare(b.roomNumber)
    );
  }

  public async findById(id: string): Promise<Room | null> {
    return this.rooms.get(id) ?? null;
  }
}
