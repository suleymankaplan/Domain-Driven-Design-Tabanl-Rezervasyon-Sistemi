import { DateRange } from '../value-objects/DateRange';
import { Money } from '../value-objects/Money';
import { RoomType } from '../value-objects/RoomType';

export interface RoomProps {
  id: string;
  roomNumber: string;
  name: string;
  type: RoomType;
  capacity: number;
  pricePerNight: Money;
  amenities: string[];
}

export class Room {
  public readonly id: string;
  public readonly roomNumber: string;
  public readonly name: string;
  public readonly type: RoomType;
  public readonly capacity: number;
  public readonly pricePerNight: Money;
  public readonly amenities: readonly string[];

  private constructor(props: RoomProps) {
    this.id = props.id;
    this.roomNumber = props.roomNumber;
    this.name = props.name;
    this.type = props.type;
    this.capacity = props.capacity;
    this.pricePerNight = props.pricePerNight;
    this.amenities = Object.freeze([...props.amenities]);
    Object.freeze(this);
  }

  public static create(props: RoomProps): Room {
    if (!props.id || !props.roomNumber || !props.name) {
      throw new Error('Oda kimliği, oda numarası ve adı zorunludur.');
    }
    if (!Number.isInteger(props.capacity) || props.capacity < 1) {
      throw new Error('Oda kapasitesi en az 1 tam sayı olmalıdır.');
    }
    return new Room(props);
  }

  public canAccommodate(guestCount: number): boolean {
    return (
      Number.isInteger(guestCount) &&
      guestCount >= 1 &&
      guestCount <= this.capacity
    );
  }

  public calculateTotalPrice(dateRange: DateRange): Money {
    return this.pricePerNight.multiply(dateRange.nights());
  }
}
