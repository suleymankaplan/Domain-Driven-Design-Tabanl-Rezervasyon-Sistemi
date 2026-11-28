import { Currency, Room, RoomType } from '../../domain';

export interface RoomDTO {
  id: string;
  roomNumber: string;
  name: string;
  type: RoomType;
  capacity: number;
  pricePerNight: number;
  currency: Currency;
  amenities: string[];
  available: boolean;
}

export function toRoomDTO(room: Room, available: boolean): RoomDTO {
  return {
    id: room.id,
    roomNumber: room.roomNumber,
    name: room.name,
    type: room.type,
    capacity: room.capacity,
    pricePerNight: room.pricePerNight.amount,
    currency: room.pricePerNight.currency,
    amenities: [...room.amenities],
    available
  };
}
