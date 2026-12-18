import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient, ApiDomainError } from '../api/client';
import type { RoomDTO } from '../types/api';
import { Assistant } from './Assistant';

const ROOMS: RoomDTO[] = [
  {
    id: 'room-101',
    roomNumber: '101',
    name: 'Standart Şehir Manzaralı',
    type: 'STANDARD',
    capacity: 2,
    pricePerNight: 1800,
    currency: 'TRY',
    amenities: ['Wi-Fi', 'Çalışma Masası'],
    available: true
  },
  {
    id: 'room-201',
    roomNumber: '201',
    name: 'Deluxe Deniz Manzaralı',
    type: 'DELUXE',
    capacity: 3,
    pricePerNight: 2900,
    currency: 'TRY',
    amenities: ['Wi-Fi', 'Deniz Manzarası'],
    available: true
  }
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Assistant', () => {
  it('shows rate limit message on 429 without falling back to local search', async () => {
    const user = userEvent.setup();
    const apply = vi.fn();
    vi.spyOn(apiClient, 'assistant').mockRejectedValueOnce(
      new ApiDomainError(
        'RATE_LIMIT_EXCEEDED',
        'Çok hızlı istek gönderdiniz. Lütfen bir dakika bekleyip tekrar deneyin.',
        429
      )
    );

    render(
      <Assistant
        checkIn="2099-03-01"
        checkOut="2099-03-03"
        disabled={false}
        rooms={ROOMS}
        count={2}
        apply={apply}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Oda asistanını aç' }));
    await user.type(screen.getByLabelText('Oda tercihiniz'), '2 kişi deniz');
    await user.click(screen.getByRole('button', { name: 'Mesaj gönder' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Çok hızlı istek gönderdiniz.'
    );
    expect(apply).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Forma aktar' })).not.toBeInTheDocument();
  });

  it('shows local fallback as a room card without silently mutating the form when backend is unreachable', async () => {
    const user = userEvent.setup();
    const apply = vi.fn();
    vi.spyOn(apiClient, 'assistant').mockRejectedValueOnce(
      new ApiDomainError('NETWORK_ERROR', 'Sunucuya bağlanılamadı.', 0)
    );

    render(
      <Assistant
        checkIn="2099-03-01"
        checkOut="2099-03-03"
        disabled={false}
        rooms={ROOMS}
        count={2}
        apply={apply}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Oda asistanını aç' }));
    await user.type(
      screen.getByLabelText('Oda tercihiniz'),
      '3 kişi deniz 3.000 TL'
    );
    await user.click(screen.getByRole('button', { name: 'Mesaj gönder' }));

    expect(await screen.findByText(/201 · Deluxe Deniz Manzaralı/)).toBeInTheDocument();
    expect(apply).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Forma aktar' }));
    expect(apply).toHaveBeenCalledWith(
      'room-201',
      3,
      '2099-03-01',
      '2099-03-03'
    );
  });

  it('keeps chat open when dates change, clears stale cards, and resets server context on next turn', async () => {
    const user = userEvent.setup();
    const apply = vi.fn();
    const spy = vi.spyOn(apiClient, 'assistant').mockResolvedValue({
      guests: 2,
      checkIn: '2099-03-01',
      checkOut: '2099-03-03',
      rooms: [{ ...ROOMS[1], totalPrice: 5800 }],
      reply: 'Önerilen oda kartını inceleyebilirsiniz.',
      fallback: true
    });

    const { rerender } = render(
      <Assistant
        checkIn="2099-03-01"
        checkOut="2099-03-03"
        disabled={false}
        rooms={ROOMS}
        count={2}
        apply={apply}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Oda asistanını aç' }));
    await user.type(screen.getByLabelText('Oda tercihiniz'), '2 kişi deniz');
    await user.click(screen.getByRole('button', { name: 'Mesaj gönder' }));

    expect(await screen.findByText(/201 · Deluxe Deniz Manzaralı/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Gemini geçici olarak yanıt veremedi'
    );

    rerender(
      <Assistant
        checkIn="2099-04-01"
        checkOut="2099-04-04"
        disabled={false}
        rooms={ROOMS}
        count={2}
        apply={apply}
      />
    );

    // Chat dialog must stay open, stale cards must be cleared
    expect(screen.getByRole('dialog', { name: 'Oda asistanı' })).toBeInTheDocument();
    expect(screen.queryByText(/201 · Deluxe Deniz Manzaralı/)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Oda tercihiniz'), '2 kişi');
    await user.click(screen.getByRole('button', { name: 'Mesaj gönder' }));

    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(spy).toHaveBeenLastCalledWith('2 kişi', '2099-04-01', '2099-04-04', true);
  });

  it('displays seasonal suggestion dates in the card and transfers those dates to the form', async () => {
    const user = userEvent.setup();
    const apply = vi.fn();
    vi.spyOn(apiClient, 'assistant').mockResolvedValueOnce({
      guests: 2,
      checkIn: '2027-07-15',
      checkOut: '2027-07-17',
      rooms: [
        {
          ...ROOMS[0],
          available: true,
          pricePerNight: 2934,
          totalPrice: 5868,
          pricing: {
            multiplier: 1.63,
            totalPrice: 5868,
            baseTotalPrice: 3600,
            occupancyRate: 0,
            demandLevel: 'NORMAL',
            seasonLabel: 'Yaz zirve sezonu',
            factors: [{ code: 'SEASON', label: 'Yaz zirve sezonu', percent: 65 }]
          }
        }
      ],
      reply: 'Önerilen oda kartını inceleyebilirsiniz.',
      fallback: false
    });

    // Room 101 is unavailable on the form's current winter dates, but available on the suggested summer dates
    const winterRooms = ROOMS.map((r) =>
      r.id === 'room-101' ? { ...r, available: false } : r
    );

    render(
      <Assistant
        checkIn="2026-12-20"
        checkOut="2026-12-22"
        disabled={false}
        rooms={winterRooms}
        count={2}
        apply={apply}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Oda asistanını aç' }));
    await user.type(
      screen.getByLabelText('Oda tercihiniz'),
      'Yazın 2 kişilik en ucuz odaları listele'
    );
    await user.click(screen.getByRole('button', { name: 'Mesaj gönder' }));

    expect(
      await screen.findByText(/15 Tem 2027 – 17 Tem 2027 \(2 gece\) · Yaz zirve sezonu/)
    ).toBeInTheDocument();

    const transferBtn = screen.getByRole('button', { name: 'Forma aktar' });
    expect(transferBtn).toBeEnabled();
    await user.click(transferBtn);

    expect(apply).toHaveBeenCalledWith(
      'room-101',
      2,
      '2027-07-15',
      '2027-07-17'
    );
  });
});
