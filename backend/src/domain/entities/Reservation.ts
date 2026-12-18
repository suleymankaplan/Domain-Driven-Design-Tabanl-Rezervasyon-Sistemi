import {
  AlreadyCancelledError,
  CancellationDeadlinePassedError,
  CapacityExceededError,
  InvalidGuestCountError,
  PastDateNotAllowedError
} from '../errors/DomainError';
import { DomainEvent } from '../events/DomainEvent';
import { ReservationCancelledEvent } from '../events/ReservationCancelledEvent';
import { ReservationCreatedEvent } from '../events/ReservationCreatedEvent';
import { DateRange, toUtcDateString } from '../value-objects/DateRange';
import { GuestInfo } from '../value-objects/GuestInfo';
import { Money } from '../value-objects/Money';
import { ReservationStatus } from '../value-objects/ReservationStatus';
import { RoomType } from '../value-objects/RoomType';
import { Room } from './Room';

const CANCELLATION_DEADLINE_HOURS = 24;
const MS_PER_HOUR = 60 * 60 * 1000;

export interface CreateReservationParams {
  id: string;
  ownerId?: string;
  room: Room;
  guest: GuestInfo;
  dateRange: DateRange;
  guestCount: number;
  now: Date;
  totalPrice?: Money;
}

export interface ReconstituteReservationProps {
  id: string;
  ownerId?: string;
  roomId: string;
  roomNumber: string;
  roomName: string;
  roomType: RoomType;
  guest: GuestInfo;
  dateRange: DateRange;
  guestCount: number;
  totalPrice: Money;
  status: ReservationStatus;
  createdAt: Date;
  cancelledAt: Date | null;
}

export class Reservation {
  public readonly ownerId?: string;
  public readonly id: string;
  public readonly roomId: string;
  public readonly roomNumber: string;
  public readonly roomName: string;
  public readonly roomType: RoomType;
  public readonly guest: GuestInfo;
  public readonly dateRange: DateRange;
  public readonly guestCount: number;
  public readonly totalPrice: Money;
  public readonly createdAt: Date;

  private _status: ReservationStatus;
  private _cancelledAt: Date | null;
  private _domainEvents: DomainEvent[] = [];

  private constructor(props: ReconstituteReservationProps) {
    this.id = props.id;
    this.ownerId = props.ownerId;
    this.roomId = props.roomId;
    this.roomNumber = props.roomNumber;
    this.roomName = props.roomName;
    this.roomType = props.roomType;
    this.guest = props.guest;
    this.dateRange = props.dateRange;
    this.guestCount = props.guestCount;
    this.totalPrice = props.totalPrice;
    this._status = props.status;
    this.createdAt = new Date(props.createdAt.getTime());
    this._cancelledAt = props.cancelledAt
      ? new Date(props.cancelledAt.getTime())
      : null;
  }

  public get status(): ReservationStatus {
    return this._status;
  }

  public get cancelledAt(): Date | null {
    return this._cancelledAt ? new Date(this._cancelledAt.getTime()) : null;
  }

  public static create(params: CreateReservationParams): Reservation {
    const { id, room, guest, dateRange, guestCount, now } = params;

    if (dateRange.isCheckInInPast(now)) {
      throw new PastDateNotAllowedError(
        `Giriş tarihi bugünden (${toUtcDateString(now)}) önce olamaz.`,
        {
          checkIn: dateRange.checkIn,
          todayUtc: toUtcDateString(now)
        }
      );
    }

    if (
      typeof guestCount !== 'number' ||
      !Number.isInteger(guestCount) ||
      guestCount < 1
    ) {
      throw new InvalidGuestCountError(
        'Misafir sayısı en az 1 tam sayı olmalıdır.',
        { provided: guestCount }
      );
    }

    if (!room.canAccommodate(guestCount)) {
      throw new CapacityExceededError(
        `Misafir sayısı (${guestCount}) seçilen odanın kapasitesini (${room.capacity} kişi) aşamaz.`,
        {
          guestCount,
          roomCapacity: room.capacity,
          roomId: room.id,
          roomNumber: room.roomNumber
        }
      );
    }

    const totalPrice = params.totalPrice ?? room.calculateTotalPrice(dateRange);
    const createdAt = new Date(now.getTime());

    const reservation = new Reservation({
      id,
      ownerId: params.ownerId,
      roomId: room.id,
      roomNumber: room.roomNumber,
      roomName: room.name,
      roomType: room.type,
      guest,
      dateRange,
      guestCount,
      totalPrice,
      status: 'CONFIRMED',
      createdAt,
      cancelledAt: null
    });

    reservation.recordEvent(
      new ReservationCreatedEvent(
        {
          reservationId: reservation.id,
          roomId: reservation.roomId,
          roomNumber: reservation.roomNumber,
          roomName: reservation.roomName,
          roomType: reservation.roomType,
          guestName: reservation.guest.fullName,
          guestEmail: reservation.guest.email.value,
          guestPhone: reservation.guest.phone,
          checkIn: reservation.dateRange.checkIn,
          checkOut: reservation.dateRange.checkOut,
          nights: reservation.dateRange.nights(),
          guestCount: reservation.guestCount,
          totalPrice: reservation.totalPrice.amount,
          currency: reservation.totalPrice.currency,
          createdAt: reservation.createdAt.toISOString()
        },
        createdAt
      )
    );

    return reservation;
  }

  public static reconstitute(props: ReconstituteReservationProps): Reservation {
    return new Reservation(props);
  }

  public cancel(now: Date, reason?: string): void {
    if (this._status === 'CANCELLED') {
      throw new AlreadyCancelledError(this.id);
    }

    const checkInDateTime = this.dateRange.checkInDateTimeUtc();
    const msRemaining = checkInDateTime.getTime() - now.getTime();
    const minMsRequired = CANCELLATION_DEADLINE_HOURS * MS_PER_HOUR;

    if (msRemaining < minMsRequired) {
      throw new CancellationDeadlinePassedError(
        `Giriş saatine (${checkInDateTime.toISOString()}) 24 saatten az kaldığı için rezervasyon iptal edilemez.`,
        {
          reservationId: this.id,
          checkInDateTimeUtc: checkInDateTime.toISOString(),
          requestedAtUtc: now.toISOString(),
          hoursRemaining: Math.round((msRemaining / MS_PER_HOUR) * 100) / 100,
          minimumHoursRequired: CANCELLATION_DEADLINE_HOURS
        }
      );
    }

    const cancelledAt = new Date(now.getTime());
    this._status = 'CANCELLED';
    this._cancelledAt = cancelledAt;

    const normalizedReason =
      typeof reason === 'string' && reason.trim().length > 0
        ? reason.trim()
        : null;

    this.recordEvent(
      new ReservationCancelledEvent(
        {
          reservationId: this.id,
          roomId: this.roomId,
          roomNumber: this.roomNumber,
          roomName: this.roomName,
          roomType: this.roomType,
          guestName: this.guest.fullName,
          guestEmail: this.guest.email.value,
          checkIn: this.dateRange.checkIn,
          checkOut: this.dateRange.checkOut,
          nights: this.dateRange.nights(),
          totalPrice: this.totalPrice.amount,
          currency: this.totalPrice.currency,
          cancelledAt: cancelledAt.toISOString(),
          reason: normalizedReason
        },
        cancelledAt
      )
    );
  }

  public isActive(): boolean {
    return this._status === 'CONFIRMED';
  }

  public overlapsActiveStay(otherDateRange: DateRange): boolean {
    return this.isActive() && this.dateRange.overlapsWith(otherDateRange);
  }

  public pullDomainEvents(): DomainEvent[] {
    const events = [...this._domainEvents];
    this._domainEvents = [];
    return events;
  }

  private recordEvent(event: DomainEvent): void {
    this._domainEvents.push(event);
  }
}
