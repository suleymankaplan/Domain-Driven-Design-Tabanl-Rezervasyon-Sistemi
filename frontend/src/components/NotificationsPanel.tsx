import type { NotificationDTO } from '../types/api';
import { EVENT_LABELS, formatDateTime } from '../utils/format';

interface NotificationsPanelProps {
  notifications: NotificationDTO[];
  loading: boolean;
}

export function NotificationsPanel({
  notifications,
  loading,
}: NotificationsPanelProps) {
  return (
    <section
      className="card section-card notifications-section"
      aria-labelledby="notifications-heading"
    >
      <div className="section-header section-header--split">
        <div>
          <span className="section-step">Domain Events</span>
          <h2 id="notifications-heading" className="section-title">
            Domain Events &amp; E-posta Simülasyonu
          </h2>
          <p className="section-description">
            Aggregate Root tarafından yayınlanan <code>ReservationCreated</code>{' '}
            ve <code>ReservationCancelled</code> olayları otomatik olarak
            simüle e-posta bildirimine dönüştürülür.
          </p>
        </div>
        <span className="count-pill" data-testid="notifications-count">
          {notifications.length} Bildirim
        </span>
      </div>

      {loading ? (
        <div className="empty-state">Bildirimler yükleniyor…</div>
      ) : notifications.length === 0 ? (
        <div className="empty-state" data-testid="notifications-empty">
          Henüz tetiklenmiş bir Domain Event bildirimi bulunmuyor.
        </div>
      ) : (
        <div className="notifications-list" data-testid="notifications-list">
          {notifications.map((item) => {
            const isCancelled = item.eventName === 'ReservationCancelled';
            const friendlyLabel = EVENT_LABELS[item.eventName] ?? item.eventName;

            return (
              <article
                key={item.id}
                className="notification-card"
                data-testid={`notification-card-${item.id}`}
              >
                <div className="notification-top">
                  <div className="notification-event-group">
                    <code
                      className={`event-badge ${
                        isCancelled
                          ? 'event-badge--cancelled'
                          : 'event-badge--created'
                      }`}
                    >
                      {item.eventName}
                    </code>
                    <span className="event-friendly-label">{friendlyLabel}</span>
                    <span className="channel-badge">{item.channel}</span>
                  </div>
                  <time className="notification-time" dateTime={item.sentAt}>
                    {formatDateTime(item.sentAt)}
                  </time>
                </div>

                <div className="notification-meta">
                  <div>
                    <span className="meta-key">Alıcı:</span>{' '}
                    <strong>{item.recipientEmail}</strong>
                  </div>
                  <div>
                    <span className="meta-key">Konu:</span>{' '}
                    <strong>{item.subject}</strong>
                  </div>
                  <div>
                    <span className="meta-key">Rezervasyon:</span>{' '}
                    <code>#{item.reservationId.slice(0, 8)}</code>
                  </div>
                </div>

                <pre className="email-body">{item.body}</pre>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
