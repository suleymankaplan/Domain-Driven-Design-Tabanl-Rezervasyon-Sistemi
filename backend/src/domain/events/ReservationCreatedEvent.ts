import { Currency } from '../value-objects/Money';
import { RoomType } from '../value-objects/RoomType';
import { DomainEvent, generateDomainEventId } from './DomainEvent';

export interface ReservationCreatedPayload {
  readonly reservationId: string;
  readonly roomId: string;
  readonly roomNumber: string;
  readonly roomName: string;
  readonly roomType: RoomType;
  readonly guestName: string;
  readonly guestEmail: string;
  readonly guestPhone: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly nights: number;
  readonly guestCount: number;
  readonly totalPrice: number;
  readonly currency: Currency;
  readonly createdAt: string;
}

export class ReservationCreatedEvent
  implements DomainEvent<ReservationCreatedPayload>
{
  public static readonly EVENT_NAME = 'ReservationCreated' as const;

  public readonly eventId: string;
  public readonly eventName = ReservationCreatedEvent.EVENT_NAME;
  public readonly occurredAt: string;
  public readonly payload: ReservationCreatedPayload;

  constructor(payload: ReservationCreatedPayload, occurredAt: Date) {
    this.eventId = generateDomainEventId();
    this.occurredAt = occurredAt.toISOString();
    this.payload = Object.freeze({ ...payload });
    Object.freeze(this);
  }
}
