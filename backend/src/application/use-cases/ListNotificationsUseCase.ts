import { INotificationRepository } from '../../domain';
import { NotificationDTO, toNotificationDTO } from '../dto/NotificationDTO';

export class ListNotificationsUseCase {
  constructor(
    private readonly notificationRepository: INotificationRepository
  ) {}

  public async execute(): Promise<NotificationDTO[]> {
    const notifications = await this.notificationRepository.findAll();
    return notifications.map(toNotificationDTO);
  }
}
