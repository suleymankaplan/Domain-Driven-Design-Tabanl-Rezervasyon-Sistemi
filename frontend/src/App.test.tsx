import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import type {
  HealthResponse,
  NotificationDTO,
  ReservationDTO,
  RoomDTO,
} from './types/api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const BASE_HEALTH: HealthResponse = {
  status: 'ok',
  storage: 'postgres',
  timestamp: '2026-06-10T10:00:00.000Z',
};

const INITIAL_ROOMS: RoomDTO[] = [
  {
    id: 'room-101',
    roomNumber: '101',
    name: 'Standart Şehir Manzaralı',
    type: 'STANDARD',
    capacity: 2,
    pricePerNight: 1800,
    currency: 'TRY',
    amenities: ['Wi-Fi', 'Klima', 'Çalışma Masası'],
    available: true,
  },
  {
    id: 'room-201',
    roomNumber: '201',
    name: 'Deluxe Boğaz Manzaralı',
    type: 'DELUXE',
    capacity: 3,
    pricePerNight: 2900,
    currency: 'TRY',
    amenities: ['Wi-Fi', 'Balkon', 'Minibar'],
    available: false,
  },
  {
    id: 'room-301',
    roomNumber: '301',
    name: 'Executive Suit',
    type: 'SUITE',
    capacity: 4,
    pricePerNight: 4800,
    currency: 'TRY',
    amenities: ['Wi-Fi', 'Jakuzi', 'Oturma Odası'],
    available: true,
  },
];

const INITIAL_RESERVATIONS: ReservationDTO[] = [
  {
    id: 'res-confirmed-001',
    roomId: 'room-201',
    roomNumber: '201',
    roomName: 'Deluxe Boğaz Manzaralı',
    roomType: 'DELUXE',
    guestName: 'Mehmet Demir',
    guestEmail: 'mehmet@ornek.com',
    guestPhone: '+905551112233',
    checkIn: '2027-07-10',
    checkOut: '2027-07-13',
    nights: 3,
    guestCount: 2,
    totalPrice: 8700,
    currency: 'TRY',
    status: 'CONFIRMED',
    createdAt: '2026-06-09T09:15:00.000Z',
    cancelledAt: null,
  },
  {
    id: 'res-cancelled-002',
    roomId: 'room-101',
    roomNumber: '101',
    roomName: 'Standart Şehir Manzaralı',
    roomType: 'STANDARD',
    guestName: 'Zeynep Kaya',
    guestEmail: 'zeynep@ornek.com',
    guestPhone: '+905554445566',
    checkIn: '2027-08-01',
    checkOut: '2027-08-03',
    nights: 2,
    guestCount: 1,
    totalPrice: 3600,
    currency: 'TRY',
    status: 'CANCELLED',
    createdAt: '2026-06-08T12:00:00.000Z',
    cancelledAt: '2026-06-08T16:30:00.000Z',
  },
];

const INITIAL_NOTIFICATIONS: NotificationDTO[] = [
  {
    id: 'notif-001',
    eventName: 'ReservationCreated',
    reservationId: 'res-confirmed-001',
    recipientEmail: 'mehmet@ornek.com',
    subject: 'Rezervasyon Onayı — Oda 201',
    body: 'Sayın Mehmet Demir, 2027-07-10 - 2027-07-13 tarihleri için rezervasyonunuz onaylandı.',
    sentAt: '2026-06-09T09:15:01.000Z',
    channel: 'EMAIL_SIMULATION',
  },
];

interface MockServerOptions {
  createError?: { status: number; code: string; message: string };
  cancelError?: { status: number; code: string; message: string };
  roomsErrorForDate?: (checkIn: string | null) => {
    status: number;
    code: string;
    message: string;
  } | null;
}

function createFetchMock(options: MockServerOptions = {}) {
  let rooms = INITIAL_ROOMS.map((r) => ({ ...r }));
  let reservations = INITIAL_RESERVATIONS.map((r) => ({ ...r }));
  let notifications = INITIAL_NOTIFICATIONS.map((n) => ({ ...n }));
  let createdSeq = 0;

  const mockFetch = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const urlStr = typeof input === 'string' ? input : input.toString();
      const url = new URL(urlStr);
      const method = (init?.method ?? 'GET').toUpperCase();

      if (url.pathname === '/api/health' && method === 'GET') {
        return jsonResponse(BASE_HEALTH);
      }

      if (url.pathname === '/api/rooms' && method === 'GET') {
        const checkIn = url.searchParams.get('checkIn');
        if (options.roomsErrorForDate) {
          const err = options.roomsErrorForDate(checkIn);
          if (err) {
            return jsonResponse(
              { error: { code: err.code, message: err.message } },
              err.status
            );
          }
        }
        return jsonResponse({ data: rooms });
      }

      if (url.pathname === '/api/reservations' && method === 'GET') {
        const statusFilter = url.searchParams.get('status');
        const filtered = statusFilter
          ? reservations.filter((r) => r.status === statusFilter)
          : reservations;
        return jsonResponse({ data: filtered });
      }

      if (url.pathname === '/api/reservations' && method === 'POST') {
        if (options.createError) {
          return jsonResponse(
            {
              error: {
                code: options.createError.code,
                message: options.createError.message,
              },
            },
            options.createError.status
          );
        }

        const payload = JSON.parse(String(init?.body ?? '{}'));
        const room = rooms.find((r) => r.id === payload.roomId) ?? rooms[0];
        createdSeq += 1;
        const created: ReservationDTO = {
          id: `res-created-${createdSeq}`,
          roomId: room.id,
          roomNumber: room.roomNumber,
          roomName: room.name,
          roomType: room.type,
          guestName: payload.guestName,
          guestEmail: payload.guestEmail,
          guestPhone: payload.guestPhone,
          checkIn: payload.checkIn,
          checkOut: payload.checkOut,
          nights: 2,
          guestCount: payload.guestCount,
          totalPrice: room.pricePerNight * 2,
          currency: 'TRY',
          status: 'CONFIRMED',
          createdAt: '2026-06-10T11:00:00.000Z',
          cancelledAt: null,
        };

        reservations = [created, ...reservations];
        rooms = rooms.map((r) =>
          r.id === room.id ? { ...r, available: false } : r
        );
        notifications = [
          {
            id: `notif-created-${createdSeq}`,
            eventName: 'ReservationCreated',
            reservationId: created.id,
            recipientEmail: created.guestEmail,
            subject: `Rezervasyon Onayı — Oda ${created.roomNumber}`,
            body: `Sayın ${created.guestName}, Oda ${created.roomNumber} için yeni rezervasyonunuz oluşturuldu.`,
            sentAt: '2026-06-10T11:00:01.000Z',
            channel: 'EMAIL_SIMULATION',
          },
          ...notifications,
        ];

        return jsonResponse({ data: created }, 201);
      }

      const cancelMatch = /^\/api\/reservations\/([^/]+)\/cancel$/.exec(
        url.pathname
      );
      if (cancelMatch && method === 'POST') {
        if (options.cancelError) {
          return jsonResponse(
            {
              error: {
                code: options.cancelError.code,
                message: options.cancelError.message,
              },
            },
            options.cancelError.status
          );
        }

        const targetId = decodeURIComponent(cancelMatch[1]);
        const target = reservations.find((r) => r.id === targetId);
        if (!target) {
          return jsonResponse(
            {
              error: {
                code: 'RESERVATION_NOT_FOUND',
                message: 'Rezervasyon bulunamadı.',
              },
            },
            404
          );
        }

        const updated: ReservationDTO = {
          ...target,
          status: 'CANCELLED',
          cancelledAt: '2026-06-10T12:00:00.000Z',
        };
        reservations = reservations.map((r) =>
          r.id === targetId ? updated : r
        );
        rooms = rooms.map((r) =>
          r.id === target.roomId ? { ...r, available: true } : r
        );
        notifications = [
          {
            id: 'notif-cancelled-001',
            eventName: 'ReservationCancelled',
            reservationId: updated.id,
            recipientEmail: updated.guestEmail,
            subject: `Rezervasyon İptali — Oda ${updated.roomNumber}`,
            body: `Sayın ${updated.guestName}, Oda ${updated.roomNumber} rezervasyonunuz iptal edilmiştir.`,
            sentAt: '2026-06-10T12:00:01.000Z',
            channel: 'EMAIL_SIMULATION',
          },
          ...notifications,
        ];

        return jsonResponse({ data: updated }, 200);
      }

      if (url.pathname === '/api/notifications' && method === 'GET') {
        return jsonResponse({ data: notifications });
      }

      return jsonResponse(
        { error: { code: 'NOT_FOUND', message: 'Endpoint bulunamadı.' } },
        404
      );
    }
  );

  return mockFetch;
}

describe('Otel Odası Rezervasyon Sistemi — DDD MVP Frontend', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('odaları, rezervasyonları, sağlık durumunu ve Domain Events bildirimlerini görüntüler', async () => {
    const mockFetch = createFetchMock();
    vi.stubGlobal('fetch', mockFetch);

    render(<App />);

    expect(
      screen.getByRole('heading', {
        name: /Otel Odası Rezervasyon Sistemi — DDD MVP/i,
      })
    ).toBeInTheDocument();

    // Backend sağlık durumu & PostgreSQL bilgisi
    await waitFor(() => {
      expect(screen.getByTestId('health-status')).toHaveTextContent(
        'Backend Bağlı'
      );
      expect(screen.getByTestId('health-status')).toHaveTextContent(
        'PostgreSQL'
      );
    });

    // Odalar ve müsaitlik rozetleri
    const room101 = await screen.findByTestId('room-card-room-101');
    expect(room101).toHaveTextContent('Standart Şehir Manzaralı');
    expect(room101).toHaveTextContent('Müsait');

    const room201 = screen.getByTestId('room-card-room-201');
    expect(room201).toHaveTextContent('Deluxe Boğaz Manzaralı');
    expect(room201).toHaveTextContent('Dolu');

    // Rezervasyon listesi
    const reservationsList = await screen.findByTestId('reservations-list');
    expect(reservationsList).toHaveTextContent('Mehmet Demir');
    expect(reservationsList).toHaveTextContent('Zeynep Kaya');

    // Domain Events & E-posta Simülasyonu paneli
    const notificationsList = await screen.findByTestId('notifications-list');
    expect(notificationsList).toHaveTextContent('ReservationCreated');
    expect(notificationsList).toHaveTextContent('mehmet@ornek.com');
    expect(notificationsList).toHaveTextContent('Rezervasyon Onayı — Oda 201');
  });

  it('başarılı rezervasyon oluşturur, listeyi ve Domain Events bildirimlerini günceller', async () => {
    const user = userEvent.setup();
    const mockFetch = createFetchMock();
    vi.stubGlobal('fetch', mockFetch);

    render(<App />);

    // Suit odayı seç (room-301)
    const suitCard = await screen.findByTestId('room-card-room-301');
    await user.click(suitCard);
    expect(suitCard).toHaveAttribute('aria-pressed', 'true');

    // Form alanlarını doldur
    await user.type(screen.getByLabelText('Ad Soyad'), 'Ayşe Yılmaz');
    await user.type(screen.getByLabelText('E-posta'), 'ayse@ornek.com');
    await user.type(screen.getByLabelText('Telefon'), '+90 555 987 65 43');
    const guestCountInput = screen.getByLabelText('Misafir Sayısı');
    await user.clear(guestCountInput);
    await user.type(guestCountInput, '3');

    await user.click(
      screen.getByRole('button', { name: 'Rezervasyon Oluştur' })
    );

    // Başarı mesajı
    const successBanner = await screen.findByTestId('create-success-banner');
    expect(successBanner).toHaveTextContent('Ayşe Yılmaz');
    expect(successBanner).toHaveTextContent('Oda 301');

    // Misafir bilgileri aniden silinmemeli ve az önce tutulan oda için "dolu görünüyor" uyarısı gösterilmemeli
    expect(screen.getByLabelText('Ad Soyad')).toHaveValue('Ayşe Yılmaz');
    expect(screen.getByLabelText('E-posta')).toHaveValue('ayse@ornek.com');
    expect(screen.getByLabelText('Telefon')).toHaveValue('+90 555 987 65 43');
    expect(screen.getByTestId('summary-just-booked')).toBeInTheDocument();
    expect(
      screen.queryByTestId('summary-unavailable-warning')
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Bu oda seçilen tarihlerde dolu görünüyor/i)
    ).not.toBeInTheDocument();

    // Rezervasyon listesine eklendi
    const reservationsList = screen.getByTestId('reservations-list');
    await waitFor(() => {
      expect(reservationsList).toHaveTextContent('Ayşe Yılmaz');
      expect(reservationsList).toHaveTextContent('Executive Suit');
    });

    // Bildirim akışına ReservationCreated e-postası eklendi
    const notificationsList = screen.getByTestId('notifications-list');
    await waitFor(() => {
      expect(notificationsList).toHaveTextContent('ayse@ornek.com');
      expect(notificationsList).toHaveTextContent(
        'Rezervasyon Onayı — Oda 301'
      );
    });

    // POST /api/reservations çağrısını payload ile doğrula
    const postCall = mockFetch.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith('/api/reservations') && init?.method === 'POST'
    );
    expect(postCall).toBeDefined();
    const sentBody = JSON.parse(String(postCall?.[1]?.body));
    expect(sentBody).toMatchObject({
      roomId: 'room-301',
      guestName: 'Ayşe Yılmaz',
      guestEmail: 'ayse@ornek.com',
      guestPhone: '+90 555 987 65 43',
      guestCount: 3,
    });

    // "Yeni Rezervasyon Yap" tıklandığında form temizlenir, başarı mesajı kapanır ve müsait oda seçilir
    await user.click(
      screen.getByRole('button', { name: 'Yeni Rezervasyon Yap' })
    );

    expect(screen.getByLabelText('Ad Soyad')).toHaveValue('');
    expect(screen.getByLabelText('E-posta')).toHaveValue('');
    expect(screen.getByLabelText('Telefon')).toHaveValue('');
    expect(
      screen.queryByTestId('create-success-banner')
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('summary-just-booked')
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('room-card-room-101')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('rezervasyon sonrası başka bir dolu oda seçildiğinde veya tarih değiştiğinde başarı durumunu temizler ve müsaitlik uyarısını gösterir', async () => {
    const user = userEvent.setup();
    const mockFetch = createFetchMock();
    vi.stubGlobal('fetch', mockFetch);

    render(<App />);

    const suitCard = await screen.findByTestId('room-card-room-301');
    await user.click(suitCard);

    await user.type(screen.getByLabelText('Ad Soyad'), 'Selin Koç');
    await user.type(screen.getByLabelText('E-posta'), 'selin@ornek.com');
    await user.type(screen.getByLabelText('Telefon'), '+90 555 777 88 99');

    await user.click(
      screen.getByRole('button', { name: 'Rezervasyon Oluştur' })
    );

    await screen.findByTestId('create-success-banner');
    expect(
      screen.queryByTestId('summary-unavailable-warning')
    ).not.toBeInTheDocument();

    // Başka bir dolu odayı seç (room-201) -> başarı bannerı kapanır ve dolu uyarısı görünür
    await user.click(screen.getByTestId('room-card-room-201'));

    expect(
      screen.queryByTestId('create-success-banner')
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId('summary-unavailable-warning')
    ).toBeInTheDocument();

    // Tekrar müsait odayı rezerve edip tarih değiştirince başarı durumu temizlenir
    await user.click(screen.getByTestId('room-card-room-101'));
    await user.click(
      screen.getByRole('button', { name: 'Rezervasyon Oluştur' })
    );
    await screen.findByTestId('create-success-banner');
    expect(screen.getByTestId('summary-just-booked')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Çıkış Tarihi'), {
      target: { value: '2027-09-10' },
    });
    await waitFor(() => {
      expect(
        screen.queryByTestId('create-success-banner')
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId('summary-just-booked')
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText('Müsaitlik güncelleniyor…')
      ).not.toBeInTheDocument();
    });
  });

  it('çakışan oda rezervasyonunda ROOM_NOT_AVAILABLE kodunu ve Türkçe kural mesajını gösterir', async () => {
    const user = userEvent.setup();
    const mockFetch = createFetchMock({
      createError: {
        status: 409,
        code: 'ROOM_NOT_AVAILABLE',
        message:
          'Seçilen oda bu tarih aralığında başka bir aktif rezervasyonla çakışıyor.',
      },
    });
    vi.stubGlobal('fetch', mockFetch);

    render(<App />);

    // Dolu görünen odayı bilinçli olarak seç
    const bookedRoom = await screen.findByTestId('room-card-room-201');
    await user.click(bookedRoom);

    await user.type(screen.getByLabelText('Ad Soyad'), 'Can Aydın');
    await user.type(screen.getByLabelText('E-posta'), 'can@ornek.com');
    await user.type(screen.getByLabelText('Telefon'), '+905553334455');

    await user.click(
      screen.getByRole('button', { name: 'Rezervasyon Oluştur' })
    );

    const errorAlert = await screen.findByTestId('create-domain-error');
    expect(errorAlert).toHaveTextContent('ROOM_NOT_AVAILABLE');
    expect(errorAlert).toHaveTextContent('HTTP 409');
    expect(errorAlert).toHaveTextContent(
      'Seçilen oda bu tarih aralığında başka bir aktif rezervasyonla çakışıyor.'
    );
  });

  it('kapasite aşımında tarayıcı engeli olmadan sunucuya gönderir ve CAPACITY_EXCEEDED hatasını gösterir', async () => {
    const user = userEvent.setup();
    const mockFetch = createFetchMock({
      createError: {
        status: 400,
        code: 'CAPACITY_EXCEEDED',
        message: 'Misafir sayısı oda kapasitesini aşamaz.',
      },
    });
    vi.stubGlobal('fetch', mockFetch);

    render(<App />);

    await screen.findByTestId('room-card-room-101');
    await user.type(screen.getByLabelText('Ad Soyad'), 'Deniz Aksoy');
    await user.type(screen.getByLabelText('E-posta'), 'deniz@ornek.com');
    await user.type(screen.getByLabelText('Telefon'), '+905550001122');

    const guestCountInput = screen.getByLabelText('Misafir Sayısı');
    await user.clear(guestCountInput);
    await user.type(guestCountInput, '6');

    await user.click(
      screen.getByRole('button', { name: 'Rezervasyon Oluştur' })
    );

    const errorAlert = await screen.findByTestId('create-domain-error');
    expect(errorAlert).toHaveTextContent('CAPACITY_EXCEEDED');
    expect(errorAlert).toHaveTextContent(
      'Misafir sayısı oda kapasitesini aşamaz.'
    );
  });

  it('geçmiş tarih gönderildiğinde PAST_DATE_NOT_ALLOWED hatasını gösterir', async () => {
    const user = userEvent.setup();
    const mockFetch = createFetchMock({
      roomsErrorForDate: (checkIn) =>
        checkIn === '2020-01-01'
          ? {
              status: 400,
              code: 'PAST_DATE_NOT_ALLOWED',
              message: 'Giriş tarihi bugünden önce olamaz.',
            }
          : null,
      createError: {
        status: 400,
        code: 'PAST_DATE_NOT_ALLOWED',
        message: 'Giriş tarihi bugünden önce olamaz.',
      },
    });
    vi.stubGlobal('fetch', mockFetch);

    render(<App />);

    await screen.findByTestId('room-card-room-101');

    fireEvent.change(screen.getByLabelText('Giriş Tarihi'), {
      target: { value: '2020-01-01' },
    });
    fireEvent.change(screen.getByLabelText('Çıkış Tarihi'), {
      target: { value: '2020-01-03' },
    });

    await user.type(screen.getByLabelText('Ad Soyad'), 'Ece Arslan');
    await user.type(screen.getByLabelText('E-posta'), 'ece@ornek.com');
    await user.type(screen.getByLabelText('Telefon'), '+905552223344');

    await user.click(
      screen.getByRole('button', { name: 'Rezervasyon Oluştur' })
    );

    const errorAlert = await screen.findByTestId('create-domain-error');
    expect(errorAlert).toHaveTextContent('PAST_DATE_NOT_ALLOWED');
    expect(errorAlert).toHaveTextContent('Giriş tarihi bugünden önce olamaz.');
  });

  it('rezervasyonları CONFIRMED ve CANCELLED sekmeleriyle filtreler', async () => {
    const user = userEvent.setup();
    const mockFetch = createFetchMock();
    vi.stubGlobal('fetch', mockFetch);

    render(<App />);

    // Başlangıçta Tümü gösteriliyor
    const list = await screen.findByTestId('reservations-list');
    expect(list).toHaveTextContent('Mehmet Demir');
    expect(list).toHaveTextContent('Zeynep Kaya');

    // Onaylı sekmesine tıkla
    await user.click(screen.getByRole('tab', { name: 'Onaylı' }));
    await waitFor(() => {
      const updatedList = screen.getByTestId('reservations-list');
      expect(updatedList).toHaveTextContent('Mehmet Demir');
      expect(updatedList).not.toHaveTextContent('Zeynep Kaya');
    });

    // İptal Edildi sekmesine tıkla
    await user.click(screen.getByRole('tab', { name: 'İptal Edildi' }));
    await waitFor(() => {
      const updatedList = screen.getByTestId('reservations-list');
      expect(updatedList).toHaveTextContent('Zeynep Kaya');
      expect(updatedList).not.toHaveTextContent('Mehmet Demir');
    });

    // Doğru query parametrelerinin gönderildiğini doğrula
    const reservationGets = mockFetch.mock.calls
      .filter(
        ([url, init]) =>
          String(url).includes('/api/reservations') &&
          (!init?.method || init.method === 'GET')
      )
      .map(([url]) => String(url));

    expect(
      reservationGets.some((u) => u.endsWith('/api/reservations?status=CONFIRMED'))
    ).toBe(true);
    expect(
      reservationGets.some((u) => u.endsWith('/api/reservations?status=CANCELLED'))
    ).toBe(true);
  });

  it('onaylı rezervasyonu iptal eder, durumu günceller ve ReservationCancelled bildirimini gösterir', async () => {
    const user = userEvent.setup();
    const mockFetch = createFetchMock();
    vi.stubGlobal('fetch', mockFetch);

    render(<App />);

    const cancelBtn = await screen.findByTestId('cancel-btn-res-confirmed-001');
    await user.click(cancelBtn);

    const cancelSuccess = await screen.findByTestId('cancel-success-banner');
    expect(cancelSuccess).toHaveTextContent('Rezervasyon iptal edildi');
    expect(cancelSuccess).toHaveTextContent('Mehmet Demir');

    // İptal edilen kart artık İptal Et butonu barındırmaz ve İptal Edildi durumundadır
    await waitFor(() => {
      const card = screen.getByTestId('reservation-card-res-confirmed-001');
      expect(card).toHaveTextContent('İptal Edildi');
      expect(within(card).queryByRole('button', { name: 'İptal Et' })).toBeNull();
    });

    // Oda 201 yeniden müsait hale gelir
    await waitFor(() => {
      expect(screen.getByTestId('room-card-room-201')).toHaveTextContent(
        'Müsait'
      );
    });

    // ReservationCancelled bildirimi görünür
    await waitFor(() => {
      const notificationsList = screen.getByTestId('notifications-list');
      expect(notificationsList).toHaveTextContent('ReservationCancelled');
      expect(notificationsList).toHaveTextContent(
        'Rezervasyon İptali — Oda 201'
      );
    });
  });

  it('24 saat iptal kuralı ihlalinde CANCELLATION_DEADLINE_PASSED hatasını gösterir', async () => {
    const user = userEvent.setup();
    const mockFetch = createFetchMock({
      cancelError: {
        status: 409,
        code: 'CANCELLATION_DEADLINE_PASSED',
        message: 'Giriş saatine 24 saatten az kaldığı için iptal edilemez.',
      },
    });
    vi.stubGlobal('fetch', mockFetch);

    render(<App />);

    const cancelBtn = await screen.findByTestId('cancel-btn-res-confirmed-001');
    await user.click(cancelBtn);

    const cancelError = await screen.findByTestId('cancel-domain-error');
    expect(cancelError).toHaveTextContent('CANCELLATION_DEADLINE_PASSED');
    expect(cancelError).toHaveTextContent('HTTP 409');
    expect(cancelError).toHaveTextContent(
      'Giriş saatine 24 saatten az kaldığı için iptal edilemez.'
    );
  });

  it('Aktif İş Kuralları paneli açılıp kapatılabilir', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', createFetchMock());

    render(<App />);

    expect(screen.getByText('Geçmiş Tarih Engeli')).toBeInTheDocument();

    const toggleButton = screen.getByRole('button', { name: 'Gizle' });
    await user.click(toggleButton);

    expect(screen.queryByText('Geçmiş Tarih Engeli')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Kuralları Göster/i })
    ).toBeInTheDocument();
  });
});
