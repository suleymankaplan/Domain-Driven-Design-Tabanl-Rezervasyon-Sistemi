import { INotificationService, ReservationCancelledEvent } from '../../../domain';

export class ReservationCancelledNotificationHandler {
  constructor(private readonly notificationService: INotificationService) {}

  public async handle(event: ReservationCancelledEvent): Promise<void> {
    await this.notificationService.sendReservationCancellation(event);
  }
}
