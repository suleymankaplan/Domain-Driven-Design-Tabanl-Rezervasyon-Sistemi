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
    expect(apply).toHaveBeenCalledWith('room-201', 3);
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
});
