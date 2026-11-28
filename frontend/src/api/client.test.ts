import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient, ApiDomainError } from './client';
import { calculateNights, formatCurrency } from '../utils/format';

describe('apiClient & format helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('domain error yanıtlarını ApiDomainError olarak fırlatır', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            error: {
              code: 'INVALID_EMAIL',
              message: 'Geçerli bir e-posta adresi girilmelidir.',
            },
          }),
          {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          }
        )
      )
    );

    await expect(
      apiClient.createReservation({
        roomId: 'room-101',
        guestName: 'Test Kullanıcı',
        guestEmail: 'gecersiz-email',
        guestPhone: '+905551112233',
        checkIn: '2027-01-10',
        checkOut: '2027-01-12',
        guestCount: 2,
      })
    ).rejects.toMatchObject({
      name: 'ApiDomainError',
      code: 'INVALID_EMAIL',
      status: 400,
      message: 'Geçerli bir e-posta adresi girilmelidir.',
    });
  });

  it('ağ hatasında NETWORK_ERROR kodlu ApiDomainError üretir', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      })
    );

    try {
      await apiClient.getHealth();
      expect.unreachable('ApiDomainError fırlatılmalıydı');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiDomainError);
      expect((err as ApiDomainError).code).toBe('NETWORK_ERROR');
    }
  });

  it('gece sayısını ve TRY para birimini doğru hesaplar', () => {
    expect(calculateNights('2026-06-10', '2026-06-15')).toBe(5);
    expect(calculateNights('2026-06-15', '2026-06-15')).toBeNull();
    expect(calculateNights('2026-06-15', '2026-06-10')).toBeNull();
    expect(formatCurrency(3600, 'TRY')).toMatch(/3\.600/);
  });
});
