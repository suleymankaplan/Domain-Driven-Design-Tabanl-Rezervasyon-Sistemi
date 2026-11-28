import { INotificationRepository, NotificationRecord } from '../../../domain';

interface StoredNotification {
  record: NotificationRecord;
  sequence: number;
}

export class InMemoryNotificationRepository implements INotificationRepository {
  private readonly records: StoredNotification[] = [];
  private sequenceCounter = 0;

  public async save(notification: NotificationRecord): Promise<void> {
    this.sequenceCounter += 1;
    this.records.push({
      record: { ...notification },
      sequence: this.sequenceCounter
    });
  }

  public async findAll(): Promise<NotificationRecord[]> {
    return [...this.records]
      .sort((a, b) => {
        const timeDiff =
          new Date(b.record.sentAt).getTime() -
          new Date(a.record.sentAt).getTime();
        if (timeDiff !== 0) {
          return timeDiff;
        }
        return b.sequence - a.sequence;
      })
      .map((item) => ({ ...item.record }));
  }
}
