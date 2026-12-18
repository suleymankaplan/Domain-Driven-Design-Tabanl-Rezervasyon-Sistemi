import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { DemandLevel, RoomDTO } from '../types/api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function buildRooms(level: DemandLevel): RoomDTO[] {
  const adjustment =
    level === 'LOW' ? -10 : level === 'HIGH' ? 20 : level === 'PEAK' ? 40 : 0;
  const multiplier = 1 + adjustment / 100;
  const pricePerNight = Math.round(1800 * multiplier);

  return [
    {
      id: 'room-101',
      roomNumber: '101',
      name: 'Standart Şehir Manzaralı',
      type: 'STANDARD',
      capacity: 2,
      basePricePerNight: 1800,
      pricePerNight,
      currency: 'TRY',
      amenities: ['Wi-Fi', 'Klima'],
      available: true,
      pricing: {
        multiplier,
        totalPrice: pricePerNight * 2,
        baseTotalPrice: 3600,
        occupancyRate: 0.4,
        demandLevel: level,
        seasonLabel: 'Yaz zirve sezonu',
        factors:
          adjustment !== 0
            ? [
                {
                  code: 'DEMAND_LEVEL',
                  label:
                    level === 'PEAK'
                      ? 'Zirve / Festival çarpanı'
                      : 'Talep çarpanı',
                  percent: adjustment
                }
              ]
            : []
      }
    }
  ];
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Dynamic Pricing UI & Reception Demand Simulator', () => {
  it('hides demand simulator for guests while showing occupancy and demand status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(typeof input === 'string' ? input : input.toString());
        if (url.pathname === '/api/health') {
          return jsonResponse({ status: 'ok', storage: 'memory', timestamp: '2026-11-01T10:00:00Z' });
        }
        if (url.pathname === '/api/pricing/demand') {
          return jsonResponse({ data: { level: 'NORMAL', label: 'Normal', adjustmentPercent: 0 } });
        }
        if (url.pathname === '/api/rooms') {
          return jsonResponse({ data: buildRooms('NORMAL') });
        }
        return jsonResponse({ data: [] });
      })
    );

    render(<App isStaff={false} />);

    expect(await screen.findByText('Dinamik Fiyatlandırma')).toBeInTheDocument();
    expect(screen.getByText('Yaz zirve sezonu')).toBeInTheDocument();
    expect(screen.getByText('%40')).toBeInTheDocument();
    expect(
      screen.queryByRole('group', { name: 'Resepsiyon talep simülatörü' })
    ).not.toBeInTheDocument();
  });

  it('allows reception to switch demand to PEAK and updates room badge and breakdown live', async () => {
    const user = userEvent.setup();
    let activeLevel: DemandLevel = 'NORMAL';

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(typeof input === 'string' ? input : input.toString());
        const method = (init?.method ?? 'GET').toUpperCase();

        if (url.pathname === '/api/health') {
          return jsonResponse({ status: 'ok', storage: 'memory', timestamp: '2026-11-01T10:00:00Z' });
        }
        if (url.pathname === '/api/pricing/demand' && method === 'GET') {
          return jsonResponse({
            data: { level: activeLevel, label: activeLevel === 'PEAK' ? 'Zirve / Festival' : 'Normal', adjustmentPercent: activeLevel === 'PEAK' ? 40 : 0 }
          });
        }
        if (url.pathname === '/api/pricing/demand' && method === 'PUT') {
          const parsed = JSON.parse(String(init?.body ?? '{}'));
          activeLevel = parsed.level;
          return jsonResponse({
            data: { level: activeLevel, label: 'Zirve / Festival', adjustmentPercent: 40 }
          });
        }
        if (url.pathname === '/api/rooms') {
          return jsonResponse({ data: buildRooms(activeLevel) });
        }
        return jsonResponse({ data: [] });
      })
    );

    render(<App isStaff={true} />);

    const peakBtn = await screen.findByRole('button', { name: 'Zirve (+%40)' });
    await user.click(peakBtn);

    expect(await screen.findByText(/\+%40 · Zirve \/ Festival çarpanı/)).toBeInTheDocument();
    expect(screen.getByText('Taban Tutar')).toBeInTheDocument();
    expect(screen.getByTestId('summary-total-price')).toHaveTextContent('5.040');
  });
});
