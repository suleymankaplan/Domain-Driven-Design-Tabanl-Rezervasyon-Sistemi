import type { ReservationDTO, ReservationFilter } from '../types/api';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  ROOM_TYPE_LABELS,
  STATUS_LABELS,
} from '../utils/format';
import { DomainErrorAlert, type DomainErrorState } from './DomainErrorAlert';

interface ReservationListSectionProps {
  reservations: ReservationDTO[];
  loading: boolean;
  activeFilter: ReservationFilter;
  onFilterChange: (filter: ReservationFilter) => void;
  onCancelReservation: (reservationId: string) => void;
  cancellingId: string | null;
  cancelError: DomainErrorState | null;
  onDismissCancelError: () => void;
  cancelSuccessMessage: string | null;
  onDismissCancelSuccess: () => void;
}

const FILTER_TABS: Array<{ value: ReservationFilter; label: string }> = [
  { value: 'ALL', label: 'Tümü' },
  { value: 'CONFIRMED', label: 'Onaylı' },
  { value: 'CANCELLED', label: 'İptal Edildi' },
];

export function ReservationListSection({
  reservations,
  loading,
  activeFilter,
  onFilterChange,
  onCancelReservation,
  cancellingId,
  cancelError,
  onDismissCancelError,
  cancelSuccessMessage,
  onDismissCancelSuccess,
}: ReservationListSectionProps) {
  return (
    <section
      className="card section-card"
      aria-labelledby="reservations-list-heading"
    >
      <div className="section-header section-header--split">
        <div>
          <span className="section-step">2. Adım</span>
          <h2 id="reservations-list-heading" className="section-title">
            Rezervasyon Listesi &amp; İptal
          </h2>
          <p className="section-description">
            Aktif ve iptal edilmiş rezervasyonları filtreleyin; iptal işleminde
            24 saat kuralı sunucu tarafından doğrulanır.
          </p>
        </div>

        <div
          className="filter-tabs"
          role="tablist"
          aria-label="Rezervasyon durum filtresi"
        >
          {FILTER_TABS.map((tab) => {
            const isActive = activeFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`filter-tab ${isActive ? 'filter-tab--active' : ''}`}
                onClick={() => onFilterChange(tab.value)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <DomainErrorAlert
        error={cancelError}
        title="İptal Kural İhlali (Domain Error)"
        onDismiss={onDismissCancelError}
        testId="cancel-domain-error"
      />

      {cancelSuccessMessage && (
        <div
          className="success-banner"
          role="status"
          aria-live="polite"
          data-testid="cancel-success-banner"
        >
          <div className="success-banner-content">
            <span className="success-check" aria-hidden="true">
              ✓
            </span>
            <span>{cancelSuccessMessage}</span>
          </div>
          <button
            type="button"
            className="banner-dismiss"
            onClick={onDismissCancelSuccess}
            aria-label="İptal bildirimini kapat"
          >
            ×
          </button>
        </div>
      )}

      {loading ? (
        <div className="empty-state">Rezervasyonlar yükleniyor…</div>
      ) : reservations.length === 0 ? (
        <div className="empty-state" data-testid="reservations-empty">
          {activeFilter === 'ALL'
            ? 'Henüz kayıtlı rezervasyon bulunmuyor.'
            : activeFilter === 'CONFIRMED'
              ? 'Onaylı rezervasyon bulunmuyor.'
              : 'İptal edilmiş rezervasyon bulunmuyor.'}
        </div>
      ) : (
        <div className="reservations-list" data-testid="reservations-list">
          {reservations.map((reservation) => {
            const isConfirmed = reservation.status === 'CONFIRMED';
            const isCancelling = cancellingId === reservation.id;

            return (
              <article
                key={reservation.id}
                className={`reservation-item ${
                  !isConfirmed ? 'reservation-item--cancelled' : ''
                }`}
                data-testid={`reservation-card-${reservation.id}`}
              >
                <div className="reservation-item-header">
                  <div className="reservation-room-info">
                    <span className="room-number">
                      Oda {reservation.roomNumber}
                    </span>
                    <strong className="reservation-room-name">
                      {reservation.roomName}
                    </strong>
                    <span
                      className={`room-type-badge room-type--${reservation.roomType.toLowerCase()}`}
                    >
                      {ROOM_TYPE_LABELS[reservation.roomType]}
                    </span>
                  </div>

                  <div className="reservation-header-right">
                    <span
                      className={`status-badge status-badge--${reservation.status.toLowerCase()}`}
                    >
                      {STATUS_LABELS[reservation.status]}
                    </span>
                    <code className="reservation-id-tag">
                      #{reservation.id.slice(0, 8)}
                    </code>
                  </div>
                </div>

                <div className="reservation-details-grid">
                  <div className="detail-group">
                    <span className="detail-label">Misafir</span>
                    <strong className="detail-value">
                      {reservation.guestName}
                    </strong>
                    <span className="detail-sub">
                      {reservation.guestEmail} · {reservation.guestPhone}
                    </span>
                  </div>

                  <div className="detail-group">
                    <span className="detail-label">Konaklama</span>
                    <strong className="detail-value">
                      {formatDate(reservation.checkIn)} →{' '}
                      {formatDate(reservation.checkOut)}
                    </strong>
                    <span className="detail-sub">
                      {reservation.nights} gece · {reservation.guestCount} kişi
                    </span>
                  </div>

                  <div className="detail-group">
                    <span className="detail-label">Toplam Tutar</span>
                    <strong className="detail-price">
                      {formatCurrency(
                        reservation.totalPrice,
                        reservation.currency
                      )}
                    </strong>
                    <span className="detail-sub">
                      Oluşturulma: {formatDateTime(reservation.createdAt)}
                    </span>
                    {reservation.cancelledAt && (
                      <span className="detail-sub detail-sub--cancelled">
                        İptal: {formatDateTime(reservation.cancelledAt)}
                      </span>
                    )}
                  </div>
                </div>

                {isConfirmed && (
                  <div className="reservation-actions">
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => onCancelReservation(reservation.id)}
                      disabled={isCancelling}
                      data-testid={`cancel-btn-${reservation.id}`}
                    >
                      {isCancelling ? 'İptal Ediliyor…' : 'İptal Et'}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
