import { NotificationChannel, NotificationRecord } from '../../domain';

export interface NotificationDTO {
  id: string;
  eventName: string;
  reservationId: string;
  recipientEmail: string;
  subject: string;
  body: string;
  sentAt: string;
  channel: NotificationChannel;
}

export function toNotificationDTO(record: NotificationRecord): NotificationDTO {
  return {
    id: record.id,
    eventName: record.eventName,
    reservationId: record.reservationId,
    recipientEmail: record.recipientEmail,
    subject: record.subject,
    body: record.body,
    sentAt: record.sentAt,
    channel: record.channel
  };
}
