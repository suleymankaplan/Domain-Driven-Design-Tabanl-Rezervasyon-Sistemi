export type RoomType = 'STANDARD' | 'DELUXE' | 'SUITE';

export const ROOM_TYPES: readonly RoomType[] = ['STANDARD', 'DELUXE', 'SUITE'] as const;

export const ROOM_TYPE_LABELS: Readonly<Record<RoomType, string>> = {
  STANDARD: 'Standart',
  DELUXE: 'Deluxe',
  SUITE: 'Suit'
};

export function isRoomType(value: string): value is RoomType {
  return (ROOM_TYPES as readonly string[]).includes(value);
}
