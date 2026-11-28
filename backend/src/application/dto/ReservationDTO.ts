import { Currency, Reservation, ReservationStatus, RoomType } from '../../domain';

export interface ReservationDTO {
  id: string;
  roomId: string;
  roomNumber: string;
  roomName: string;
  roomType: RoomType;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guestCount: number;
  totalPrice: number;
  currency: Currency;
  status: ReservationStatus;
  createdAt: string;
  cancelledAt: string | null;
}

export function toReservationDTO(reservation: Reservation): ReservationDTO {
  return {
    id: reservation.id,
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
    status: reservation.status,
    createdAt: reservation.createdAt.toISOString(),
    cancelledAt: reservation.cancelledAt
      ? reservation.cancelledAt.toISOString()
      : null
  };
}
