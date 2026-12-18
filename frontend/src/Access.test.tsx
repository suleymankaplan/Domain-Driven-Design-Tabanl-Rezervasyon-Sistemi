import { fireEvent, render, screen } from '@testing-library/react';
import { it, expect, vi, afterEach } from 'vitest';
import { Access } from './Access';

afterEach(() => vi.unstubAllGlobals());

it('logs in, transfers a suggestion into the form and logs out', async () => {
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('/login')) return Response.json({ token: 'demo-token' });
    if (url.endsWith('/health')) return Response.json({ status: 'ok', storage: 'memory', timestamp: new Date().toISOString() });
    if (url.endsWith('/assistant')) return new Response(null,{status:503});
    if (url.includes('/rooms')) return Response.json({ data: [{
      id: 'room-201', name: 'Deniz Manzaralı', type: 'DELUXE', available: true, capacity: 3,
      pricePerNight: 2900, roomNumber: '201', amenities: [], currency: 'TRY'
    }] });
    if (new Headers(init.headers).get('Authorization') !== 'Bearer demo-token') return new Response(null, { status: 401 });
    return Response.json({ data: [] });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<Access />);
  expect(fetchMock).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Erişim anahtarı'), { target: { value: 'sample' } });
  fireEvent.click(screen.getByText('Giriş yap'));
  expect(screen.queryByRole('dialog')).toBeNull();
  const launcher = await screen.findByRole('button',{name:'Oda asistanını aç'});
  fireEvent.click(launcher);
  fireEvent.change(await screen.findByPlaceholderText(/3 kişi/), { target: { value: '3 kişi deniz manzaralı' } });
  fireEvent.keyDown(screen.getByLabelText('Oda tercihiniz'),{key:'Escape'});
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(launcher).toHaveFocus();
  fireEvent.click(launcher);
  expect(screen.getByLabelText('Oda tercihiniz')).toHaveValue('3 kişi deniz manzaralı');
  fireEvent.click(screen.getByLabelText('Mesaj gönder'));
  expect(await screen.findByText(/201 · Deniz Manzaralı/)).toBeInTheDocument();
  expect(document.getElementById('guestCount')).toHaveValue(2);
  fireEvent.click(screen.getByRole('button', { name: 'Forma aktar' }));
  expect(document.getElementById('guestCount')).toHaveValue(3);
  fireEvent.click(screen.getByText('Çıkış yap'));
  expect(await screen.findByText('Giriş yap')).toBeInTheDocument();
  expect(screen.queryByLabelText('Oda asistanını aç')).toBeNull();
});
