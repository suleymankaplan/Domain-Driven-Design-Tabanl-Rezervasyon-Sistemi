import {
  INotificationRepository,
  NotificationChannel,
  NotificationRecord
} from '../../../domain';
import { PgPoolLike } from './PostgresDatabase';

interface NotificationRow {
  id: string;
  event_name: string;
  reservation_id: string;
  recipient_email: string;
  subject: string;
  body: string;
  sent_at: string | Date;
  channel: NotificationChannel;
}

function mapNotificationRow(row: NotificationRow): NotificationRecord {
  return {
    id: row.id,
    eventName: row.event_name,
    reservationId: row.reservation_id,
    recipientEmail: row.recipient_email,
    subject: row.subject,
    body: row.body,
    sentAt: new Date(row.sent_at).toISOString(),
    channel: row.channel
  };
}

export class PostgresNotificationRepository implements INotificationRepository {
  constructor(private readonly pool: PgPoolLike) {}

  public async save(notification: NotificationRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO notifications (
         id, event_name, reservation_id, recipient_email, subject, body, sent_at, channel
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        notification.id,
        notification.eventName,
        notification.reservationId,
        notification.recipientEmail,
        notification.subject,
        notification.body,
        notification.sentAt,
        notification.channel
      ]
    );
  }

  public async findAll(): Promise<NotificationRecord[]> {
    const result = await this.pool.query<NotificationRow>(
      `SELECT id, event_name, reservation_id, recipient_email, subject, body, sent_at, channel
       FROM notifications
       ORDER BY sent_at DESC`
    );
    return result.rows.map(mapNotificationRow);
  }
}
