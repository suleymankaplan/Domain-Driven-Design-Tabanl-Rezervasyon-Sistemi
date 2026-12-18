import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../../src/presentation/app';
import { createInMemoryContainer } from '../../src/container';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function setup() {
  vi.stubEnv('GEMINI_API_KEY', 'test-key');
  const password = 'only-for-test-fixture';
  const app = createApp(createInMemoryContainer(), { misafir1: password });
  await request(app).post('/api/assistant').expect(401);
  const login = await request(app)
    .post('/api/login')
    .send({ user: 'misafir1', password })
    .expect(200);
  const agent = request
    .agent(app)
    .set('Authorization', 'Bearer ' + login.body.token);
  return (message: string, reset = false) =>
    agent
      .post('/api/assistant')
      .send({ message, reset, checkIn: '2099-03-01', checkOut: '2099-03-03' });
}

it('keeps messages, dates and inventory local and remembers the first offer', async () => {
  const send = await setup();
  const payloads: string[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    payloads.push(String(init.body));
    return Response.json({
      candidates: [
        { content: { parts: [{ text: 'Seçenekleri inceleyebilirsiniz.' }] } }
      ]
    });
  });

  const first = await send('iki kişi deniz 3000 TL secret@example.org').expect(
    200
  );
  expect(first.body.fallback).toBe(false);
  // 2099-03-01 is >30 days ahead (-10% early bird -> 2610 * 2 = 5220)
  expect(first.body.rooms[0]).toMatchObject({
    roomNumber: '201',
    totalPrice: 5220
  });
  expect((await send('daha ucuz').expect(200)).body.rooms[0].roomNumber).toBe(
    '101'
  );
  expect((await send('ilkini').expect(200)).body.rooms[0].roomNumber).toBe(
    '201'
  );
  await send('3 kişi teras', true).expect(200);
  expect(payloads[0]).toEqual(payloads[3]);
  expect(payloads.join('')).not.toMatch(
    /secret|2099|misafir1|3000|201|deniz|teras|Deluxe/
  );
  expect((await send('2 kişi toplam 3000 TL', true)).body.rooms).toEqual([]);
  await send('2 kişi').expect(200);
  const rateLimited = await send('2 kişi').expect(429);
  expect(rateLimited.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
  expect(payloads).toHaveLength(6);
});

it('parses decimal thousand budgets and clears sticky filters across turns', async () => {
  const send = await setup();
  vi.stubGlobal('fetch', async () =>
    Response.json({
      candidates: [
        { content: { parts: [{ text: 'Önerilen kartları inceleyebilirsiniz.' }] } }
      ]
    })
  );

  // "2,5 bin TL" must parse as 2500 TL (not 5000 TL)
  const decimalBudget = await send('2 kişi 2,5 bin TL').expect(200);
  expect(decimalBudget.body.rooms.map((r: { roomNumber: string }) => r.roomNumber)).toEqual([
    '101',
    '102'
  ]);

  // "bütçe önemli değil" must clear the previous 2500 TL cap and trigram NLP must match "köpük banyosu" -> jakuzi
  const clearedBudget = await send('bütçe önemli değil köpük banyosu olsun').expect(200);
  expect(clearedBudget.body.rooms.map((r: { roomNumber: string }) => r.roomNumber)).toEqual([
    '301'
  ]);

  // "fark etmez" must clear the previous jakuzi preference
  const clearedPref = await send('fark etmez').expect(200);
  expect(clearedPref.body.rooms.length).toBe(3);
  expect(clearedPref.body.rooms[0].roomNumber).toBe('101');
});

it('preserves pending room comparison across turns when guest count is provided later', async () => {
  const send = await setup();
  vi.stubGlobal('fetch', async () =>
    Response.json({
      candidates: [
        { content: { parts: [{ text: 'Olanakları ve fiyatları karşılaştırabilirsiniz.' }] } }
      ]
    })
  );

  const askCount = await send('201 ile 202 odalarını karşılaştır').expect(200);
  expect(askCount.body.guests).toBe(0);
  expect(askCount.body.rooms).toEqual([]);

  const compared = await send('2 kişi').expect(200);
  expect(compared.body.guests).toBe(2);
  expect(compared.body.rooms.map((r: { roomNumber: string }) => r.roomNumber)).toEqual([
    '201',
    '202'
  ]);
});

it('preserves matched rooms with a deterministic Turkish fallback when Gemini fails', async () => {
  const send = await setup();
  vi.stubGlobal('fetch', async () => {
    throw new Error('offline');
  });

  const res = await send('iki kişi deniz manzaralı').expect(200);
  expect(res.body.fallback).toBe(true);
  expect(res.body.rooms[0]).toMatchObject({
    roomNumber: '201',
    totalPrice: 5220
  });
  expect(res.body.reply).toContain('Forma aktar');
});

it('finds the genuinely cheapest available dates across monthly and seasonal windows', async () => {
  vi.stubEnv('GEMINI_API_KEY', 'test-key');
  const password = 'only-for-test-fixture';
  const fixedClock = { now: () => new Date('2026-12-18T12:00:00.000Z') };
  const container = createInMemoryContainer({ clock: fixedClock });
  const app = createApp(container, { misafir1: password });
  const login = await request(app)
    .post('/api/login')
    .send({ user: 'misafir1', password })
    .expect(200);
  const agent = request
    .agent(app)
    .set('Authorization', 'Bearer ' + login.body.token);

  vi.stubGlobal('fetch', async () =>
    Response.json({
      candidates: [
        { content: { parts: [{ text: 'Önerilen kartları inceleyebilirsiniz.' }] } }
      ]
    })
  );

  // "Temmuz ayı için 2 kişi 2 gece en ucuz" avoids Friday/Saturday nights (+8%/+15%) and finds 2790 TL/night weekday stay
  const july = await agent
    .post('/api/assistant')
    .send({
      message: 'Temmuz ayı için 2 kişi 2 gece en ucuz',
      checkIn: '2026-12-20',
      checkOut: '2026-12-22',
      reset: true
    })
    .expect(200);

  // 2027-07-01 is Thu (01-03 hits Fri); 2027-07-04 (Sun) -> 2027-07-06 (Tue) is pure weekday in July (+65% -10% = +55% -> 2790/night)
  expect(july.body.checkIn).toBe('2027-07-04');
  expect(july.body.checkOut).toBe('2027-07-06');
  expect(july.body.guests).toBe(2);
  expect(july.body.rooms[0]).toMatchObject({
    roomNumber: '101',
    pricePerNight: 2790,
    totalPrice: 5580
  });
  expect(july.body.rooms[0].pricing.seasonLabel).toBe('Yaz zirve sezonu');

  // If room 101 is booked on 2027-07-04..06, assistant automatically shifts to the next cheapest weekday stay in July
  await container.useCases.createReservation.execute({
    roomId: 'room-101',
    guestName: 'Dolu Misafir',
    guestEmail: 'dolu@example.com',
    guestPhone: '05321112233',
    checkIn: '2027-07-04',
    checkOut: '2027-07-06',
    guestCount: 2
  });

  const julyAfterBook = await agent
    .post('/api/assistant')
    .send({
      message: 'Temmuz ayı için 2 kişi 2 gece en ucuz',
      checkIn: '2026-12-20',
      checkOut: '2026-12-22',
      reset: true
    })
    .expect(200);

  expect(julyAfterBook.body.checkIn).toBe('2027-07-06');
  expect(julyAfterBook.body.checkOut).toBe('2027-07-08');
  expect(julyAfterBook.body.rooms[0]).toMatchObject({
    roomNumber: '101',
    pricePerNight: 2790,
    totalPrice: 5580
  });

  // "Yazın 2 kişilik en ucuz odaları listele" scans Jun-Aug and picks June weekday (+45% -10% = +35% -> 2430/night)
  const summer = await agent
    .post('/api/assistant')
    .send({
      message: 'Yazın 2 kişilik en ucuz odaları listele',
      checkIn: '2026-12-20',
      checkOut: '2026-12-22',
      reset: true
    })
    .expect(200);

  expect(summer.body.checkIn).toBe('2027-06-01');
  expect(summer.body.checkOut).toBe('2027-06-03');
  expect(summer.body.rooms[0]).toMatchObject({
    roomNumber: '101',
    pricePerNight: 2430,
    totalPrice: 4860
  });
  expect(summer.body.rooms[0].pricing.seasonLabel).toBe('Yaz sezonu');

  // Follow-up turn without a new date keeps the resolved summer dates
  const followUp = await agent
    .post('/api/assistant')
    .send({
      message: 'deniz manzaralı olsun',
      checkIn: '2026-12-20',
      checkOut: '2026-12-22',
      reset: false
    })
    .expect(200);

  expect(followUp.body.checkIn).toBe('2027-06-01');
  expect(followUp.body.checkOut).toBe('2027-06-03');
  expect(followUp.body.rooms[0].roomNumber).toBe('201');
});
