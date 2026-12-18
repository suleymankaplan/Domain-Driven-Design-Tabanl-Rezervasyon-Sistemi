import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createInMemoryContainer } from '../../src/container';
import { IClock } from '../../src/domain';
import { createApp } from '../../src/presentation/app';

class TestClock implements IClock {
  private current: Date;

  constructor(isoString: string) {
    this.current = new Date(isoString);
  }

  public now(): Date {
    return new Date(this.current.getTime());
  }

  public set(isoString: string): void {
    this.current = new Date(isoString);
  }
}

async function setupTestServer(initialNow = '2026-11-01T10:00:00.000Z') {
  const clock = new TestClock(initialNow);
  const container = createInMemoryContainer({ clock, silentLogs: true });
  const password = 'staff-test-password';
  const app = createApp(container, { resepsiyon: password });
  const login = await request(app).post('/api/login').send({ user: 'resepsiyon', password });
  const agent = request.agent(app).set('Authorization', 'Bearer ' + login.body.token);
  return { agent, clock, container };
}

const VALID_PAYLOAD = {
  roomId: 'room-101',
  guestName: 'Ahmet Yılmaz',
  guestEmail: 'Ahmet.Yilmaz@Example.com',
  guestPhone: '+90 532 123 45 67',
  checkIn: '2026-11-10',
  checkOut: '2026-11-13',
  guestCount: 2
};

describe('REST API Integration Tests (Supertest)', () => {
  it('GET /api/health returns storage mode and timestamp', async () => {
    const { agent } = await setupTestServer('2026-11-01T10:00:00.000Z');
    const res = await agent.get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      status: 'ok',
      storage: 'memory',
      timestamp: '2026-11-01T10:00:00.000Z'
    });
  });

  it('GET /api/rooms returns all 5 seeded rooms and dynamically updates availability', async () => {
    const { agent } = await setupTestServer();
    const initial = await agent.get('/api/rooms');

    expect(initial.status).toBe(200);
    expect(initial.body.data).toHaveLength(5);
    expect(initial.body.data.map((r: { id: string }) => r.id)).toEqual([
      'room-101',
      'room-102',
      'room-201',
      'room-202',
      'room-301'
    ]);
    expect(initial.body.data.every((r: { available: boolean }) => r.available)).toBe(
      true
    );

    // Book room-101 for Nov 10..13
    const booking = await agent
      .post('/api/reservations')
      .send(VALID_PAYLOAD);
    expect(booking.status).toBe(201);

    // Overlapping query -> room-101 unavailable
    const overlapRooms = await agent
      .get('/api/rooms')
      .query({ checkIn: '2026-11-12', checkOut: '2026-11-14' });
    expect(overlapRooms.status).toBe(200);
    expect(
      overlapRooms.body.data.find((r: { id: string }) => r.id === 'room-101')
        .available
    ).toBe(false);

    // Adjacent checkout == checkIn query -> room-101 available
    const adjacentRooms = await agent
      .get('/api/rooms')
      .query({ checkIn: '2026-11-13', checkOut: '2026-11-15' });
    expect(adjacentRooms.status).toBe(200);
    expect(
      adjacentRooms.body.data.find((r: { id: string }) => r.id === 'room-101')
        .available
    ).toBe(true);
  });

  it('full reservation lifecycle: create, retrieve, filter, cancel, re-book freed dates, and verify notifications', async () => {
    const { agent, clock } = await setupTestServer('2026-11-01T10:00:00.000Z');

    // 1. Create reservation
    const createdRes = await agent
      .post('/api/reservations')
      .send(VALID_PAYLOAD);

    expect(createdRes.status).toBe(201);
    const created = createdRes.body.data;
    expect(created).toMatchObject({
      roomId: 'room-101',
      roomNumber: '101',
      roomName: 'Standart Şehir Manzaralı',
      roomType: 'STANDARD',
      guestName: 'Ahmet Yılmaz',
      guestEmail: 'ahmet.yilmaz@example.com',
      guestPhone: '+90 532 123 45 67',
      checkIn: '2026-11-10',
      checkOut: '2026-11-13',
      nights: 3,
      guestCount: 2,
      // Nov 10..13 is winter low season (-15% -> 1530 * 3 = 4590)
      totalPrice: 4590,
      currency: 'TRY',
      status: 'CONFIRMED',
      cancelledAt: null
    });

    // 2. Get by ID
    const getRes = await agent.get(`/api/reservations/${created.id}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.id).toBe(created.id);

    // 3. Adjacent checkout==checkin booking succeeds (201)
    const adjacentRes = await agent
      .post('/api/reservations')
      .send({
        ...VALID_PAYLOAD,
        guestName: 'Selin Kaya',
        guestEmail: 'selin@example.com',
        checkIn: '2026-11-13',
        checkOut: '2026-11-15'
      });
    expect(adjacentRes.status).toBe(201);
    // Nov 13..15: winter low season (-15%) + 2 weekend nights (+15%) = 0% -> 1800 * 2 = 3600
    expect(adjacentRes.body.data.totalPrice).toBe(3600);

    // 4. Overlapping booking rejected with 409 ROOM_NOT_AVAILABLE
    const conflictRes = await agent
      .post('/api/reservations')
      .send({
        ...VALID_PAYLOAD,
        guestName: 'Çakışan Misafir',
        guestEmail: 'conflict@example.com',
        checkIn: '2026-11-11',
        checkOut: '2026-11-12'
      });
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.error.code).toBe('ROOM_NOT_AVAILABLE');

    // 5. Cancel first reservation (more than 24h before checkIn)
    clock.set('2026-11-05T10:00:00.000Z');
    const cancelRes = await agent
      .post(`/api/reservations/${created.id}/cancel`)
      .send({ reason: 'Plan değişikliği' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('CANCELLED');
    expect(cancelRes.body.data.cancelledAt).toBe('2026-11-05T10:00:00.000Z');

    // 6. Filter by status
    const confirmedList = await agent
      .get('/api/reservations')
      .query({ status: 'CONFIRMED' });
    expect(confirmedList.status).toBe(200);
    expect(confirmedList.body.data).toHaveLength(1);
    expect(confirmedList.body.data[0].id).toBe(adjacentRes.body.data.id);

    const cancelledList = await agent
      .get('/api/reservations')
      .query({ status: 'CANCELLED' });
    expect(cancelledList.status).toBe(200);
    expect(cancelledList.body.data).toHaveLength(1);
    expect(cancelledList.body.data[0].id).toBe(created.id);

    // 7. Re-booking cancelled dates now succeeds!
    clock.set('2026-11-05T11:00:00.000Z');
    const rebookRes = await agent
      .post('/api/reservations')
      .send({
        ...VALID_PAYLOAD,
        guestName: 'Yeni Misafir',
        guestEmail: 'yeni@example.com'
      });
    expect(rebookRes.status).toBe(201);

    // 8. Notifications recorded for all 3 creations + 1 cancellation = 4
    const notifRes = await agent.get('/api/notifications');
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data).toHaveLength(4);
    expect(notifRes.body.data[0].eventName).toBe('ReservationCreated');
    expect(notifRes.body.data[1].eventName).toBe('ReservationCancelled');
    expect(notifRes.body.data[1].channel).toBe('EMAIL_SIMULATION');
    expect(notifRes.body.data[1].body).toContain('Plan değişikliği');
  });

  it('enforces all 12 DDD DomainError codes over HTTP with exact status codes', async () => {
    const { agent, clock } = await setupTestServer('2026-11-01T10:00:00.000Z');

    // 1. INVALID_DATE_RANGE (400)
    const invalidDateRes = await agent
      .post('/api/reservations')
      .send({ ...VALID_PAYLOAD, checkIn: '2026-11-15', checkOut: '2026-11-15' });
    expect(invalidDateRes.status).toBe(400);
    expect(invalidDateRes.body.error.code).toBe('INVALID_DATE_RANGE');

    const impossibleDateRes = await agent
      .post('/api/reservations')
      .send({ ...VALID_PAYLOAD, checkIn: '2026-02-30', checkOut: '2026-03-02' });
    expect(impossibleDateRes.status).toBe(400);
    expect(impossibleDateRes.body.error.code).toBe('INVALID_DATE_RANGE');

    // 2. PAST_DATE_NOT_ALLOWED (400)
    const pastRes = await agent
      .post('/api/reservations')
      .send({ ...VALID_PAYLOAD, checkIn: '2026-10-31', checkOut: '2026-11-02' });
    expect(pastRes.status).toBe(400);
    expect(pastRes.body.error.code).toBe('PAST_DATE_NOT_ALLOWED');

    // 3. MAX_STAY_EXCEEDED (400)
    const maxStayRes = await agent
      .post('/api/reservations')
      .send({ ...VALID_PAYLOAD, checkIn: '2026-11-10', checkOut: '2026-12-11' }); // 31 nights
    expect(maxStayRes.status).toBe(400);
    expect(maxStayRes.body.error.code).toBe('MAX_STAY_EXCEEDED');

    // 4. INVALID_GUEST_INFO (400) - short name & bad phone
    const badNameRes = await agent
      .post('/api/reservations')
      .send({ ...VALID_PAYLOAD, guestName: 'A' });
    expect(badNameRes.status).toBe(400);
    expect(badNameRes.body.error.code).toBe('INVALID_GUEST_INFO');

    const badPhoneRes = await agent
      .post('/api/reservations')
      .send({ ...VALID_PAYLOAD, guestPhone: '12345' });
    expect(badPhoneRes.status).toBe(400);
    expect(badPhoneRes.body.error.code).toBe('INVALID_GUEST_INFO');

    // 5. INVALID_EMAIL (400)
    const badEmailRes = await agent
      .post('/api/reservations')
      .send({ ...VALID_PAYLOAD, guestEmail: 'not-an-email' });
    expect(badEmailRes.status).toBe(400);
    expect(badEmailRes.body.error.code).toBe('INVALID_EMAIL');

    // 6. INVALID_GUEST_COUNT (400)
    const badCountRes = await agent
      .post('/api/reservations')
      .send({ ...VALID_PAYLOAD, guestCount: 0 });
    expect(badCountRes.status).toBe(400);
    expect(badCountRes.body.error.code).toBe('INVALID_GUEST_COUNT');

    // 7. CAPACITY_EXCEEDED (400)
    const capRes = await agent
      .post('/api/reservations')
      .send({ ...VALID_PAYLOAD, roomId: 'room-101', guestCount: 3 });
    expect(capRes.status).toBe(400);
    expect(capRes.body.error.code).toBe('CAPACITY_EXCEEDED');

    // 8. ROOM_NOT_FOUND (404)
    const noRoomRes = await agent
      .post('/api/reservations')
      .send({ ...VALID_PAYLOAD, roomId: 'room-999' });
    expect(noRoomRes.status).toBe(404);
    expect(noRoomRes.body.error.code).toBe('ROOM_NOT_FOUND');

    // 9. RESERVATION_NOT_FOUND (404)
    const missingGet = await agent.get('/api/reservations/non-existent');
    expect(missingGet.status).toBe(404);
    expect(missingGet.body.error.code).toBe('RESERVATION_NOT_FOUND');

    const missingCancel = await agent.post(
      '/api/reservations/non-existent/cancel'
    );
    expect(missingCancel.status).toBe(404);
    expect(missingCancel.body.error.code).toBe('RESERVATION_NOT_FOUND');

    // Create two valid reservations to test ALREADY_CANCELLED & CANCELLATION_DEADLINE_PASSED
    const resA = await agent
      .post('/api/reservations')
      .send({ ...VALID_PAYLOAD, roomId: 'room-101' });
    expect(resA.status).toBe(201);

    const resB = await agent
      .post('/api/reservations')
      .send({ ...VALID_PAYLOAD, roomId: 'room-102' });
    expect(resB.status).toBe(201);

    // 10. ROOM_NOT_AVAILABLE (409)
    const overlapRes = await agent
      .post('/api/reservations')
      .send({ ...VALID_PAYLOAD, roomId: 'room-101' });
    expect(overlapRes.status).toBe(409);
    expect(overlapRes.body.error.code).toBe('ROOM_NOT_AVAILABLE');

    // 11. ALREADY_CANCELLED (409)
    const firstCancel = await agent.post(
      `/api/reservations/${resA.body.data.id}/cancel`
    );
    expect(firstCancel.status).toBe(200);

    const secondCancel = await agent.post(
      `/api/reservations/${resA.body.data.id}/cancel`
    );
    expect(secondCancel.status).toBe(409);
    expect(secondCancel.body.error.code).toBe('ALREADY_CANCELLED');

    // 12. CANCELLATION_DEADLINE_PASSED (409) — advance clock to 23h59m before 2026-11-10T14:00:00Z
    clock.set('2026-11-09T14:01:00.000Z');
    const lateCancel = await agent.post(
      `/api/reservations/${resB.body.data.id}/cancel`
    );
    expect(lateCancel.status).toBe(409);
    expect(lateCancel.body.error.code).toBe('CANCELLATION_DEADLINE_PASSED');
  });

  it('handles malformed JSON, invalid status filter, and unknown routes cleanly', async () => {
    const { agent } = await setupTestServer();

    const invalidStatus = await agent
      .get('/api/reservations')
      .query({ status: 'UNKNOWN' });
    expect(invalidStatus.status).toBe(400);
    expect(invalidStatus.body.error.code).toBe('INVALID_RESERVATION_STATUS');

    const badJson = await agent
      .post('/api/reservations')
      .set('Content-Type', 'application/json')
      .send('{bad json');
    expect(badJson.status).toBe(400);
    expect(badJson.body.error.code).toBe('INVALID_JSON');

    const notFound = await agent.get('/api/unknown-route');
    expect(notFound.status).toBe(404);
    expect(notFound.body.error.code).toBe('NOT_FOUND');
  });
});

it('isolates guest records, notifications and cancellation while allowing reception access', async () => {
  const keys = { misafir1: 'test-first-guest-key', misafir2: 'test-second-guest-key', resepsiyon: 'staff-test-password' };
  const app = createApp(createInMemoryContainer({ clock: new TestClock('2026-11-01T10:00:00Z') }), keys);
  async function login(user: keyof typeof keys) {
    const result = await request(app).post('/api/login').send({ user, password: keys[user] }).expect(200);
    return request.agent(app).set('Authorization', 'Bearer ' + result.body.token);
  }
  await request(app).get('/api/reservations').expect(401);
  await request(app).post('/api/login').send({ user: 'resepsiyon', password: keys.misafir1 }).expect(401);
  const a = await login('misafir1');
  const b = await login('misafir2');
  const staff = await login('resepsiyon');
  const created = await a.post('/api/reservations').send({ ...VALID_PAYLOAD, ownerId: 'misafir2' }).expect(201);
  const url = '/api/reservations/' + created.body.data.id;
  await a.get(url).expect(200);
  await staff.get(url).expect(200);
  await b.get(url).expect(404);
  await b.post(url + '/cancel').send({ role: 'STAFF' }).expect(404);
  for (const path of ['/api/reservations', '/api/notifications']) {
    expect((await b.get(path).expect(200)).body.data).toEqual([]);
    expect((await a.get(path).expect(200)).body.data).toHaveLength(1);
    expect((await staff.get(path).expect(200)).body.data).toHaveLength(1);
  }
  await a.post(url + '/cancel').expect(200);
  await a.post('/api/logout').expect(204);
  await a.get(url).expect(401);
});

it('restricts demand level updates to reception and recalculates room and booking prices', async () => {
  const keys = { misafir1: 'test-first-guest-key', resepsiyon: 'staff-test-password' };
  const app = createApp(createInMemoryContainer({ clock: new TestClock('2026-11-01T10:00:00Z') }), keys);

  const initialDemand = await request(app).get('/api/pricing/demand').expect(200);
  expect(initialDemand.body.data).toMatchObject({ level: 'NORMAL', adjustmentPercent: 0 });

  await request(app).put('/api/pricing/demand').send({ level: 'PEAK' }).expect(401);

  const guestLogin = await request(app).post('/api/login').send({ user: 'misafir1', password: keys.misafir1 }).expect(200);
  const guest = request.agent(app).set('Authorization', 'Bearer ' + guestLogin.body.token);
  const forbidden = await guest.put('/api/pricing/demand').send({ level: 'PEAK' }).expect(403);
  expect(forbidden.body.error.code).toBe('FORBIDDEN');

  const staffLogin = await request(app).post('/api/login').send({ user: 'resepsiyon', password: keys.resepsiyon }).expect(200);
  const staff = request.agent(app).set('Authorization', 'Bearer ' + staffLogin.body.token);

  // Create reservation at NORMAL demand in winter low season (-15% -> 1530 * 3 = 4590)
  const firstBooking = await guest.post('/api/reservations').send(VALID_PAYLOAD).expect(201);
  expect(firstBooking.body.data.totalPrice).toBe(4590);

  // Invalid demand level rejected with 400
  const invalid = await staff.put('/api/pricing/demand').send({ level: 'SUPER' }).expect(400);
  expect(invalid.body.error.code).toBe('INVALID_DEMAND_LEVEL');

  // Staff sets PEAK (+40%); combined with winter (-15%) -> +25%
  const updated = await staff.put('/api/pricing/demand').send({ level: 'PEAK' }).expect(200);
  expect(updated.body.data).toMatchObject({ level: 'PEAK', adjustmentPercent: 40 });

  // Rooms reflect combined pricing (room-102: 1950 * 1.25 = 2438/night)
  const roomsRes = await request(app)
    .get('/api/rooms')
    .query({ checkIn: '2026-11-10', checkOut: '2026-11-13' })
    .expect(200);
  const room102 = roomsRes.body.data.find((r: { id: string }) => r.id === 'room-102');
  expect(room102.basePricePerNight).toBe(1950);
  expect(room102.pricePerNight).toBe(2438);
  expect(room102.pricing.multiplier).toBe(1.25);
  expect(room102.pricing.seasonLabel).toBe('Kış düşük sezonu');

  // Existing confirmed reservation keeps its locked price (4590)
  const locked = await guest.get('/api/reservations/' + firstBooking.body.data.id).expect(200);
  expect(locked.body.data.totalPrice).toBe(4590);

  // New reservation uses updated PEAK price (2438 * 3 = 7314)
  const secondBooking = await guest
    .post('/api/reservations')
    .send({ ...VALID_PAYLOAD, roomId: 'room-102' })
    .expect(201);
  expect(secondBooking.body.data.totalPrice).toBe(7314);
});
