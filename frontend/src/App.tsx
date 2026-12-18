import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient, ApiDomainError } from './api/client';
import type { DomainErrorState } from './components/DomainErrorAlert';
import { DomainRulesPanel } from './components/DomainRulesPanel';
import { Header } from './components/Header';
import { NotificationsPanel } from './components/NotificationsPanel';
import { ReservationFormSection } from './components/ReservationFormSection';
import { ReservationListSection } from './components/ReservationListSection';
import type {
  CreateReservationPayload,
  DemandLevel,
  DemandLevelMeta,
  HealthResponse,
  NotificationDTO,
  ReservationDTO,
  ReservationFilter,
  RoomDTO,
} from './types/api';
import { formatCurrency, getDefaultDateRange } from './utils/format';

function toDomainError(error: unknown, fallbackMessage: string): DomainErrorState {
  if (error instanceof ApiDomainError) {
    return {
      code: error.code,
      message: error.message,
      status: error.status,
    };
  }
  return {
    code: 'UNKNOWN_ERROR',
    message: error instanceof Error ? error.message : fallbackMessage,
  };
}

export interface AppProps {
  isStaff?: boolean;
}

export function App({ isStaff = false }: AppProps) {
  const defaultDates = useMemo(() => getDefaultDateRange(), []);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthStatus, setHealthStatus] = useState<
    'loading' | 'online' | 'offline'
  >('loading');
  const [demand, setDemand] = useState<DemandLevelMeta | null>(null);
  const [demandUpdating, setDemandUpdating] = useState(false);

  const [checkIn, setCheckIn] = useState(defaultDates.checkIn);
  const [checkOut, setCheckOut] = useState(defaultDates.checkOut);
  const [rooms, setRooms] = useState<RoomDTO[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [availabilityNotice, setAvailabilityNotice] = useState<string | null>(
    null
  );
  const [selectedRoomId, setSelectedRoomId] = useState('');

  const [reservations, setReservations] = useState<ReservationDTO[]>([]);
  const [reservationsLoading, setReservationsLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<ReservationFilter>('ALL');

  const [notifications, setNotifications] = useState<NotificationDTO[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<DomainErrorState | null>(null);
  const [createSuccessMessage, setCreateSuccessMessage] = useState<
    string | null
  >(null);
  const [lastCreatedReservation, setLastCreatedReservation] =
    useState<ReservationDTO | null>(null);

  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<DomainErrorState | null>(null);
  const [cancelSuccessMessage, setCancelSuccessMessage] = useState<
    string | null
  >(null);

  const [isRefreshingAll, setIsRefreshingAll] = useState(false);

  const loadHealth = useCallback(async () => {
    try {
      const data = await apiClient.getHealth();
      setHealth(data);
      setHealthStatus('online');
    } catch {
      setHealth(null);
      setHealthStatus('offline');
    }
  }, []);

  const loadDemandLevel = useCallback(async () => {
    try {
      const data = await apiClient.getDemandLevel();
      setDemand(data);
    } catch {
      /* optional endpoint in isolated UI mocks */
    }
  }, []);

  const loadRooms = useCallback(async (inDate: string, outDate: string) => {
    setRoomsLoading(true);
    try {
      const data = await apiClient.getRooms(
        inDate || undefined,
        outDate || undefined
      );
      setRooms(data);
      setAvailabilityNotice(null);
      setSelectedRoomId((prev) => {
        if (prev && data.some((room) => room.id === prev)) return prev;
        const firstAvailable = data.find((room) => room.available);
        return firstAvailable?.id ?? data[0]?.id ?? '';
      });
    } catch (error) {
      if (error instanceof ApiDomainError && error.status === 400) {
        setAvailabilityNotice(
          `Müsaitlik sorgusu domain kuralı nedeniyle hesaplanamadı (${error.code}: ${error.message}). Formu göndererek rezervasyon oluşturma hatasını doğrudan görebilirsiniz.`
        );
        // Eğer henüz odalar hiç yüklenmediyse parametresiz temel oda listesini getir
        setRooms((currentRooms) => {
          if (currentRooms.length === 0) {
            void apiClient
              .getRooms()
              .then((fallbackRooms) => {
                setRooms(fallbackRooms);
                setSelectedRoomId((prev) => prev || fallbackRooms[0]?.id || '');
              })
              .catch(() => {
                /* ignore fallback failure */
              });
          }
          return currentRooms;
        });
      } else {
        setAvailabilityNotice(
          error instanceof ApiDomainError
            ? error.message
            : 'Oda listesi alınamadı.'
        );
      }
    } finally {
      setRoomsLoading(false);
    }
  }, []);

  const loadReservations = useCallback(async (filter: ReservationFilter) => {
    setReservationsLoading(true);
    try {
      const data = await apiClient.getReservations(
        filter === 'ALL' ? undefined : filter
      );
      setReservations(data);
    } catch {
      setReservations([]);
    } finally {
      setReservationsLoading(false);
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    setNotificationsLoading(true);
    try {
      const data = await apiClient.getNotifications();
      setNotifications(data);
    } catch {
      setNotifications([]);
    } finally {
      setNotificationsLoading(false);
    }
  }, []);

  // İlk yüklemede health, talep seviyesi ve bildirimleri çek
  useEffect(() => {
    void loadHealth();
    void loadDemandLevel();
    void loadNotifications();
  }, [loadHealth, loadDemandLevel, loadNotifications]);

  // Tarih aralığı değiştikçe oda müsaitliğini güncelle
  useEffect(() => {
    let active = true;
    setRoomsLoading(true);

    apiClient
      .getRooms(checkIn || undefined, checkOut || undefined)
      .then((data) => {
        if (!active) return;
        setRooms(data);
        setAvailabilityNotice(null);
        setSelectedRoomId((prev) => {
          if (prev && data.some((room) => room.id === prev)) return prev;
          const firstAvailable = data.find((room) => room.available);
          return firstAvailable?.id ?? data[0]?.id ?? '';
        });
      })
      .catch((error) => {
        if (!active) return;
        if (error instanceof ApiDomainError && error.status === 400) {
          setAvailabilityNotice(
            `Müsaitlik sorgusu domain kuralı nedeniyle hesaplanamadı (${error.code}: ${error.message}). Formu göndererek rezervasyon oluşturma hatasını doğrudan görebilirsiniz.`
          );
        } else {
          setAvailabilityNotice(
            error instanceof ApiDomainError
              ? error.message
              : 'Oda listesi alınamadı.'
          );
        }
      })
      .finally(() => {
        if (active) setRoomsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [checkIn, checkOut]);

  // Filtre değiştikçe rezervasyonları çek
  useEffect(() => {
    let active = true;
    setReservationsLoading(true);

    apiClient
      .getReservations(activeFilter === 'ALL' ? undefined : activeFilter)
      .then((data) => {
        if (!active) return;
        setReservations(data);
      })
      .catch(() => {
        if (!active) return;
        setReservations([]);
      })
      .finally(() => {
        if (active) setReservationsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeFilter]);

  const handleRefreshAll = useCallback(async () => {
    setIsRefreshingAll(true);
    await Promise.all([
      loadHealth(),
      loadDemandLevel(),
      loadRooms(checkIn, checkOut),
      loadReservations(activeFilter),
      loadNotifications(),
    ]);
    setIsRefreshingAll(false);
  }, [
    activeFilter,
    checkIn,
    checkOut,
    loadDemandLevel,
    loadHealth,
    loadNotifications,
    loadReservations,
    loadRooms,
  ]);

  const handleDemandChange = useCallback(
    async (level: DemandLevel) => {
      setDemandUpdating(true);
      try {
        const updated = await apiClient.setDemandLevel(level);
        setDemand(updated);
        await loadRooms(checkIn, checkOut);
      } catch {
        /* ignore if unauthorized or network failure */
      } finally {
        setDemandUpdating(false);
      }
    },
    [checkIn, checkOut, loadRooms]
  );

  const handleCheckInChange = useCallback((value: string) => {
    setCheckIn(value);
    setLastCreatedReservation(null);
    setCreateSuccessMessage(null);
  }, []);

  const handleCheckOutChange = useCallback((value: string) => {
    setCheckOut(value);
    setLastCreatedReservation(null);
    setCreateSuccessMessage(null);
  }, []);

  const handleSelectRoom = useCallback(
    (roomId: string) => {
      if (roomId !== selectedRoomId) {
        setLastCreatedReservation(null);
        setCreateSuccessMessage(null);
      }
      setSelectedRoomId(roomId);
    },
    [selectedRoomId]
  );

  const handleStartNewReservation = useCallback(() => {
    setLastCreatedReservation(null);
    setCreateSuccessMessage(null);
    setSubmitError(null);
    setSelectedRoomId((prev) => {
      const firstAvailable = rooms.find((room) => room.available);
      return firstAvailable?.id ?? prev ?? rooms[0]?.id ?? '';
    });
  }, [rooms]);

  const handleCreateReservation = useCallback(
    async (payload: CreateReservationPayload): Promise<boolean> => {
      setIsSubmitting(true);
      setSubmitError(null);
      setCreateSuccessMessage(null);
      setLastCreatedReservation(null);

      try {
        const created = await apiClient.createReservation(payload);
        setLastCreatedReservation(created);
        setCreateSuccessMessage(
          `Rezervasyon onaylandı: Oda ${created.roomNumber} (${created.guestName}) · ${created.nights} gece · ${formatCurrency(created.totalPrice, created.currency)}`
        );

        await Promise.all([
          loadReservations(activeFilter),
          loadRooms(checkIn, checkOut),
          loadNotifications(),
        ]);
        return true;
      } catch (error) {
        setSubmitError(toDomainError(error, 'Rezervasyon oluşturulamadı.'));
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [activeFilter, checkIn, checkOut, loadNotifications, loadReservations, loadRooms]
  );

  const handleCancelReservation = useCallback(
    async (reservationId: string) => {
      setCancellingId(reservationId);
      setCancelError(null);
      setCancelSuccessMessage(null);

      try {
        const cancelled = await apiClient.cancelReservation(reservationId);
        setLastCreatedReservation((prev) =>
          prev && prev.id === cancelled.id ? null : prev
        );
        setCancelSuccessMessage(
          `Rezervasyon iptal edildi: Oda ${cancelled.roomNumber} (${cancelled.guestName}). Oda ilgili tarihlerde yeniden müsait duruma geçti.`
        );

        await Promise.all([
          loadReservations(activeFilter),
          loadRooms(checkIn, checkOut),
          loadNotifications(),
        ]);
      } catch (error) {
        setCancelError(toDomainError(error, 'Rezervasyon iptal edilemedi.'));
      } finally {
        setCancellingId(null);
      }
    },
    [activeFilter, checkIn, checkOut, loadNotifications, loadReservations, loadRooms]
  );

  return (
    <div className="app-shell">
      <Header
        health={health}
        healthStatus={healthStatus}
        onRefreshAll={handleRefreshAll}
        isRefreshing={isRefreshingAll}
      />

      <main className="container main-content">
        <ReservationFormSection
          rooms={rooms}
          roomsLoading={roomsLoading}
          availabilityNotice={availabilityNotice}
          checkIn={checkIn}
          checkOut={checkOut}
          selectedRoomId={selectedRoomId}
          lastCreatedReservation={lastCreatedReservation}
          isStaff={isStaff}
          demand={demand}
          demandUpdating={demandUpdating}
          onDemandChange={handleDemandChange}
          onCheckInChange={handleCheckInChange}
          onCheckOutChange={handleCheckOutChange}
          onSelectRoom={handleSelectRoom}
          onStartNewReservation={handleStartNewReservation}
          onSubmit={handleCreateReservation}
          isSubmitting={isSubmitting}
          submitError={submitError}
          onDismissError={() => setSubmitError(null)}
          successMessage={createSuccessMessage}
          onDismissSuccess={() => setCreateSuccessMessage(null)}
        />

        <DomainRulesPanel />

        <div className="lower-grid">
          <ReservationListSection
            reservations={reservations}
            loading={reservationsLoading}
            activeFilter={activeFilter}
            onFilterChange={setActiveFilter}
            onCancelReservation={handleCancelReservation}
            cancellingId={cancellingId}
            cancelError={cancelError}
            onDismissCancelError={() => setCancelError(null)}
            cancelSuccessMessage={cancelSuccessMessage}
            onDismissCancelSuccess={() => setCancelSuccessMessage(null)}
          />

          <NotificationsPanel
            notifications={notifications}
            loading={notificationsLoading}
          />
        </div>
      </main>

      <footer className="app-footer">
        <div className="container footer-inner">
          <span>
            Yazılım Mühendisliği Dönem Projesi · Domain-Driven Design (DDD) Otel
            Odası Rezervasyon Sistemi
          </span>
          <span className="footer-meta">
            React + TypeScript · REST API · Aggregate Root &amp; Domain Events
          </span>
        </div>
      </footer>
    </div>
  );
}

export default App;
