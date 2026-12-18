import { RoomDTO } from './RoomDTO';

export interface SuggestedRoomDTO extends RoomDTO {
  totalPrice: number;
}

export interface AssistantSuggestionDTO {
  guests: number;
  checkIn: string;
  checkOut: string;
  rooms: SuggestedRoomDTO[];
  reply: string;
  fallback: boolean;
}
