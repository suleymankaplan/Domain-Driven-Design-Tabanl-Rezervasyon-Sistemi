import { Room } from '../entities/Room';

export interface IRoomRepository {
  findAll(): Promise<Room[]>;
  findById(id: string): Promise<Room | null>;
}
