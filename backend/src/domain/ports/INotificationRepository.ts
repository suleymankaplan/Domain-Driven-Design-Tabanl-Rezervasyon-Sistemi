export type NotificationChannel = 'EMAIL_SIMULATION';

export interface NotificationRecord {
  readonly id: string;
  readonly eventName: string;
  readonly reservationId: string;
  readonly recipientEmail: string;
  readonly subject: string;
  readonly body: string;
  readonly sentAt: string;
  readonly channel: NotificationChannel;
}

export interface INotificationRepository {
  save(notification: NotificationRecord): Promise<void>;
  findAll(): Promise<NotificationRecord[]>;
}
