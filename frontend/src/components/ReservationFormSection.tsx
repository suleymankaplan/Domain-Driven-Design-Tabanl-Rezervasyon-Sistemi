import { Assistant } from './Assistant';
import { useState, type FormEvent } from 'react';
import type {
  CreateReservationPayload,
  DemandLevel,
  DemandLevelMeta,
  ReservationDTO,
  RoomDTO,
} from '../types/api';
import {
  calculateNights,
  formatCurrency,
  formatDate,
  ROOM_TYPE_LABELS,
} from '../utils/format';
import { DomainErrorAlert, type DomainErrorState } from './DomainErrorAlert';
import { RoomCard } from './RoomCard';

interface ReservationFormSectionProps {
  rooms: RoomDTO[];
  roomsLoading: boolean;
  availabilityNotice: string | null;
  checkIn: string;
  checkOut: string;
  selectedRoomId: string;
  lastCreatedReservation: ReservationDTO | null;
  isStaff?: boolean;
  demand?: DemandLevelMeta | null;
  demandUpdating?: boolean;
  onDemandChange?: (level: DemandLevel) => void;
  onCheckInChange: (value: string) => void;
  onCheckOutChange: (value: string) => void;
  onSelectRoom: (roomId: string) => void;
  onStartNewReservation: () => void;
  onSubmit: (payload: CreateReservationPayload) => Promise<boolean>;
  isSubmitting: boolean;
  submitError: DomainErrorState | null;
  onDismissError: () => void;
  successMessage: string | null;
  onDismissSuccess: () => void;
}

const DEMAND_OPTIONS: ReadonlyArray<{
  level: DemandLevel;
  shortLabel: string;
}> = [
  { level: 'LOW', shortLabel: 'Düşük (-%10)' },
  { level: 'NORMAL', shortLabel: 'Normal' },
  { level: 'HIGH', shortLabel: 'Yüksek (+%20)' },
  { level: 'PEAK', shortLabel: 'Zirve (+%40)' },
];

export function ReservationFormSection({
  rooms,
  roomsLoading,
  availabilityNotice,
  checkIn,
  checkOut,
  selectedRoomId,
  lastCreatedReservation,
  isStaff = false,
  demand = null,
  demandUpdating = false,
  onDemandChange,
  onCheckInChange,
  onCheckOutChange,
  onSelectRoom,
  onStartNewReservation,
  onSubmit,
  isSubmitting,
  submitError,
  onDismissError,
  successMessage,
  onDismissSuccess,
}: ReservationFormSectionProps) {
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestCountInput, setGuestCountInput] = useState('2');

  const selectedRoom = rooms.find((room) => room.id === selectedRoomId) ?? null;
  const nights = calculateNights(checkIn, checkOut);
  const parsedGuestCount =
    guestCountInput.trim() === '' ? 0 : Number(guestCountInput);
  const estimatedTotal =
    selectedRoom && nights !== null
      ? selectedRoom.pricing?.totalPrice ?? selectedRoom.pricePerNight * nights
      : null;
  const activePricing = rooms.find((room) => room.pricing)?.pricing ?? null;
  const occupancyPercent = activePricing
    ? Math.round(activePricing.occupancyRate * 100)
    : null;
  const currentDemandLevel: DemandLevel =
    demand?.level ?? activePricing?.demandLevel ?? 'NORMAL';

  const isJustBookedRoom =
    lastCreatedReservation !== null &&
    selectedRoom !== null &&
    selectedRoom.id === lastCreatedReservation.roomId &&
    checkIn === lastCreatedReservation.checkIn &&
    checkOut === lastCreatedReservation.checkOut;

  const isCapacityWarning =
    selectedRoom !== null &&
    Number.isFinite(parsedGuestCount) &&
    parsedGuestCount > selectedRoom.capacity;

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSubmit({
      roomId: selectedRoomId,
      guestName: guestName.trim(),
      guestEmail: guestEmail.trim(),
      guestPhone: guestPhone.trim(),
      checkIn,
      checkOut,
      guestCount: parsedGuestCount,
    });
  }

  function handleNewReservationClick() {
    setGuestName('');
    setGuestEmail('');
    setGuestPhone('');
    setGuestCountInput('2');
    onStartNewReservation();
  }

  return (
    <section
      className="card section-card"
      aria-labelledby="create-reservation-heading"
    >
      <div className="section-header">
        <div>
          <span className="section-step">1. Adım</span>
          <h2 id="create-reservation-heading" className="section-title">
            Oda Seçimi &amp; Rezervasyon Oluşturma
          </h2>
          <p className="section-description">
            Tarih aralığı seçerek oda müsaitliğini anlık görüntüleyin ve yeni
            rezervasyon kaydı oluşturun.
          </p>
        </div>
      </div>

      <Assistant checkIn={checkIn} checkOut={checkOut}
        disabled={roomsLoading || !!availabilityNotice || !checkIn || !checkOut}
        rooms={rooms} count={parsedGuestCount}
        apply={(room, guests, nextCheckIn, nextCheckOut) => {
          if (nextCheckIn && nextCheckIn !== checkIn) {
            onCheckInChange(nextCheckIn);
          }
          if (nextCheckOut && nextCheckOut !== checkOut) {
            onCheckOutChange(nextCheckOut);
          }
          onSelectRoom(room);
          setGuestCountInput(String(guests));
        }} />
      {/* Tarih Aralığı Seçimi */}
      <div className="date-range-bar">
        <div className="form-field">
          <label htmlFor="checkIn" className="form-label">
            Giriş Tarihi
          </label>
          <input
            id="checkIn"
            name="checkIn"
            type="date"
            className="form-input"
            value={checkIn}
            onChange={(e) => onCheckInChange(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label htmlFor="checkOut" className="form-label">
            Çıkış Tarihi
          </label>
          <input
            id="checkOut"
            name="checkOut"
            type="date"
            className="form-input"
            value={checkOut}
            onChange={(e) => onCheckOutChange(e.target.value)}
          />
        </div>

        <div className="date-range-meta">
          {nights !== null ? (
            <div className="nights-pill">
              <strong>{nights}</strong> gece konaklama
            </div>
          ) : (
            <div className="nights-pill nights-pill--warn">
              Tarih aralığı geçersiz
            </div>
          )}
          {roomsLoading && (
            <span className="inline-loading">Müsaitlik güncelleniyor…</span>
          )}
        </div>
      </div>

      {availabilityNotice && (
        <div className="info-banner" role="note">
          {availabilityNotice}
        </div>
      )}

      {(activePricing || demand || isStaff) && (
        <div className="pricing-bar" aria-label="Dinamik fiyatlandırma durumu">
          <div className="pricing-bar-info">
            <span className="pricing-bar-title">Dinamik Fiyatlandırma</span>
            <div className="pricing-bar-metrics">
              {activePricing?.seasonLabel && (
                <span className="pricing-metric-pill">
                  Sezon: <strong>{activePricing.seasonLabel}</strong>
                </span>
              )}
              {occupancyPercent !== null && (
                <span className="pricing-metric-pill">
                  Doluluk: <strong>%{occupancyPercent}</strong>
                </span>
              )}
              <span className="pricing-metric-pill">
                Talep:{' '}
                <strong>
                  {demand?.label ??
                    (currentDemandLevel === 'LOW'
                      ? 'Düşük Talep'
                      : currentDemandLevel === 'HIGH'
                        ? 'Yüksek Talep'
                        : currentDemandLevel === 'PEAK'
                          ? 'Zirve / Festival'
                          : 'Normal')}
                </strong>
              </span>
            </div>
          </div>
          {isStaff && onDemandChange && (
            <div
              className="demand-switcher"
              role="group"
              aria-label="Resepsiyon talep simülatörü"
            >
              <span className="demand-switcher-label">Talep simülatörü:</span>
              <div className="demand-switcher-buttons">
                {DEMAND_OPTIONS.map((option) => {
                  const active = currentDemandLevel === option.level;
                  return (
                    <button
                      key={option.level}
                      type="button"
                      className={`demand-btn ${active ? 'demand-btn--active' : ''}`}
                      aria-pressed={active}
                      disabled={demandUpdating}
                      onClick={() => onDemandChange(option.level)}
                    >
                      {option.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Oda Kartları */}
      <div className="rooms-block">
        <div className="block-heading-row">
          <h3 className="block-title">Odalar</h3>
          <span className="block-caption">
            Dolu odalar dahi <code>ROOM_NOT_AVAILABLE</code> kuralını test etmek
            için seçilebilir.
          </span>
        </div>

        {rooms.length === 0 ? (
          <div className="empty-state">
            {roomsLoading
              ? 'Odalar yükleniyor…'
              : 'Görüntülenecek oda bulunamadı.'}
          </div>
        ) : (
          <div className="rooms-grid">
            {rooms.map((room) => (
              <RoomCard
                key={room.id}
                room={room}
                selected={room.id === selectedRoomId}
                justBooked={isJustBookedRoom && room.id === selectedRoomId}
                onSelect={onSelectRoom}
              />
            ))}
          </div>
        )}
      </div>

      {/* Misafir Bilgileri & Fiyat Özeti */}
      <form
        className="booking-form"
        onSubmit={handleFormSubmit}
        noValidate
        aria-label="Rezervasyon oluşturma formu"
      >
        <div className="booking-form-grid">
          <div className="guest-fields">
            <h3 className="block-title">Misafir Bilgileri</h3>

            <div className="fields-two-col">
              <div className="form-field">
                <label htmlFor="guestName" className="form-label">
                  Ad Soyad
                </label>
                <input
                  id="guestName"
                  name="guestName"
                  type="text"
                  className="form-input"
                  placeholder="Örn. Ayşe Yılmaz"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="guestEmail" className="form-label">
                  E-posta
                </label>
                <input
                  id="guestEmail"
                  name="guestEmail"
                  type="email"
                  className="form-input"
                  placeholder="ayse.yilmaz@ornek.com"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="guestPhone" className="form-label">
                  Telefon
                </label>
                <input
                  id="guestPhone"
                  name="guestPhone"
                  type="tel"
                  className="form-input"
                  placeholder="+90 555 123 45 67"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="guestCount" className="form-label">
                  Misafir Sayısı
                </label>
                <input
                  id="guestCount"
                  name="guestCount"
                  type="number"
                  className="form-input"
                  value={guestCountInput}
                  onChange={(e) => setGuestCountInput(e.target.value)}
                />
              </div>
            </div>
          </div>

          <aside className="price-summary" aria-label="Fiyat özeti">
            <h3 className="price-summary-title">Rezervasyon Özeti</h3>

            {selectedRoom ? (
              <>
                <div className="summary-row">
                  <span>Seçilen Oda</span>
                  <strong>
                    Oda {selectedRoom.roomNumber} ·{' '}
                    {ROOM_TYPE_LABELS[selectedRoom.type]}
                  </strong>
                </div>
                <div className="summary-row">
                  <span>Oda Adı</span>
                  <span>{selectedRoom.name}</span>
                </div>
                <div className="summary-row">
                  <span>Tarih Aralığı</span>
                  <span>
                    {formatDate(checkIn)} → {formatDate(checkOut)}
                  </span>
                </div>
                <div className="summary-row">
                  <span>Kapasite / Misafir</span>
                  <span>
                    {Number.isFinite(parsedGuestCount) ? parsedGuestCount : 0} /{' '}
                    {selectedRoom.capacity} kişi
                  </span>
                </div>

                <div className="summary-divider" />

                {nights !== null && estimatedTotal !== null ? (
                  <>
                    <div className="summary-row">
                      <span>Hesaplama</span>
                      <span>
                        {nights} gece ×{' '}
                        {formatCurrency(
                          selectedRoom.pricePerNight,
                          selectedRoom.currency
                        )}
                      </span>
                    </div>
                    {selectedRoom.pricing &&
                      selectedRoom.pricing.factors.length > 0 && (
                        <div className="summary-pricing-breakdown">
                          <div className="summary-row summary-row--muted">
                            <span>Taban Tutar</span>
                            <span>
                              {formatCurrency(
                                selectedRoom.pricing.baseTotalPrice,
                                selectedRoom.currency
                              )}
                            </span>
                          </div>
                          {selectedRoom.pricing.factors.map((factor) => (
                            <div
                              key={factor.code}
                              className="summary-row summary-factor"
                            >
                              <span>{factor.label}</span>
                              <span
                                className={
                                  factor.percent > 0
                                    ? 'factor-delta--up'
                                    : 'factor-delta--down'
                                }
                              >
                                {factor.percent > 0
                                  ? `+%${factor.percent}`
                                  : `-%${Math.abs(factor.percent)}`}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    <div className="summary-total">
                      <span>Toplam Tutar</span>
                      <strong data-testid="summary-total-price">
                        {formatCurrency(estimatedTotal, selectedRoom.currency)}
                      </strong>
                    </div>
                  </>
                ) : (
                  <p className="summary-hint">
                    Geçerli tarih aralığı girilmedi; yine de göndererek sunucu
                    doğrulamasını gözlemleyebilirsiniz.
                  </p>
                )}

                {isJustBookedRoom ? (
                  <p
                    className="summary-confirmed"
                    data-testid="summary-just-booked"
                  >
                    Bu oda için rezervasyonunuz onaylandı (
                    <code>#{lastCreatedReservation.id.slice(0, 8)}</code>). Yeni
                    bir rezervasyon için{' '}
                    <strong>Yeni Rezervasyon Yap</strong> butonunu
                    kullanabilirsiniz.
                  </p>
                ) : (
                  !selectedRoom.available && (
                    <p
                      className="summary-warning"
                      data-testid="summary-unavailable-warning"
                    >
                      Bu oda seçilen tarihlerde dolu görünüyor (gönderimde{' '}
                      <code>ROOM_NOT_AVAILABLE</code> beklenir).
                    </p>
                  )
                )}

                {isCapacityWarning && (
                  <p className="summary-warning">
                    Misafir sayısı oda kapasitesini ({selectedRoom.capacity}{' '}
                    kişi) aşıyor (gönderimde <code>CAPACITY_EXCEEDED</code>{' '}
                    beklenir).
                  </p>
                )}
              </>
            ) : (
              <p className="summary-hint">
                Lütfen yukarıdaki listeden bir oda seçin.
              </p>
            )}

            <button
              type="submit"
              className="btn btn-primary btn-full"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? 'Rezervasyon Oluşturuluyor…'
                : 'Rezervasyon Oluştur'}
            </button>
          </aside>
        </div>

        <DomainErrorAlert
          error={submitError}
          title="Rezervasyon Kural İhlali (Domain Error)"
          onDismiss={onDismissError}
          testId="create-domain-error"
        />

        {successMessage && (
          <div
            className="success-banner"
            role="status"
            aria-live="polite"
            data-testid="create-success-banner"
          >
            <div className="success-banner-content">
              <span className="success-check" aria-hidden="true">
                ✓
              </span>
              <span>{successMessage}</span>
            </div>
            <div className="success-banner-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleNewReservationClick}
                data-testid="new-reservation-btn"
              >
                Yeni Rezervasyon Yap
              </button>
              <button
                type="button"
                className="banner-dismiss"
                onClick={onDismissSuccess}
                aria-label="Başarı mesajını kapat"
              >
                ×
              </button>
            </div>
          </div>
        )}
      </form>
    </section>
  );
}
