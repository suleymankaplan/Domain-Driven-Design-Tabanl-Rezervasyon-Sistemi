import { INotificationService, ReservationCreatedEvent } from '../../../domain';

export class ReservationCreatedNotificationHandler {
  constructor(private readonly notificationService: INotificationService) {}

  public async handle(event: ReservationCreatedEvent): Promise<void> {
    await this.notificationService.sendReservationConfirmation(event);
  }
}
