import { Currency } from '../value-objects/Money';
import { RoomType } from '../value-objects/RoomType';
import { DomainEvent, generateDomainEventId } from './DomainEvent';

export interface ReservationCancelledPayload {
  readonly reservationId: string;
  readonly roomId: string;
  readonly roomNumber: string;
  readonly roomName: string;
  readonly roomType: RoomType;
  readonly guestName: string;
  readonly guestEmail: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly nights: number;
  readonly totalPrice: number;
  readonly currency: Currency;
  readonly cancelledAt: string;
  readonly reason: string | null;
}

export class ReservationCancelledEvent
  implements DomainEvent<ReservationCancelledPayload>
{
  public static readonly EVENT_NAME = 'ReservationCancelled' as const;

  public readonly eventId: string;
  public readonly eventName = ReservationCancelledEvent.EVENT_NAME;
  public readonly occurredAt: string;
  public readonly payload: ReservationCancelledPayload;

  constructor(payload: ReservationCancelledPayload, occurredAt: Date) {
    this.eventId = generateDomainEventId();
    this.occurredAt = occurredAt.toISOString();
    this.payload = Object.freeze({ ...payload });
    Object.freeze(this);
  }
}
