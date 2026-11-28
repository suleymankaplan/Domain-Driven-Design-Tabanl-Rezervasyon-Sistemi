import { ReservationCancelledEvent } from '../events/ReservationCancelledEvent';
import { ReservationCreatedEvent } from '../events/ReservationCreatedEvent';
import { NotificationRecord } from './INotificationRepository';

export interface INotificationService {
  sendReservationConfirmation(
    event: ReservationCreatedEvent
  ): Promise<NotificationRecord>;
  sendReservationCancellation(
    event: ReservationCancelledEvent
  ): Promise<NotificationRecord>;
}
