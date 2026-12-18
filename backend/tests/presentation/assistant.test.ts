import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../../src/presentation/app';
import { createInMemoryContainer } from '../../src/container';

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function setup() {
  vi.stubEnv('GEMINI_API_KEY','test-key');
  const password = 'only-for-test-fixture';
  const app = createApp(createInMemoryContainer(),{misafir1:password});
  await request(app).post('/api/assistant').expect(401);
  const login = await request(app).post('/api/login').send({user:'misafir1',password}).expect(200);
  const agent = request.agent(app).set('Authorization','Bearer '+login.body.token);
  return (message:string,reset=false) => agent.post('/api/assistant')
    .send({message,reset,checkIn:'2099-03-01',checkOut:'2099-03-03'});
}

it('keeps messages, dates and inventory local and remembers the first offer',async () => {
  const send = await setup();
  const payloads:string[] = [];
  vi.stubGlobal('fetch',async (_url:string,init:RequestInit) => {
    payloads.push(String(init.body));
    return Response.json({candidates:[{content:{parts:[{text:'Seçenekleri inceleyebilirsiniz.'}]}}]});
  });
  const first = await send('iki kişi deniz 3000 TL secret@example.org').expect(200);
  expect(first.body.rooms[0]).toMatchObject({roomNumber:'201',totalPrice:5800});
  expect((await send('daha ucuz').expect(200)).body.rooms[0].roomNumber).toBe('101');
  expect((await send('ilkini').expect(200)).body.rooms[0].roomNumber).toBe('201');
  await send('3 kişi teras',true).expect(200);
  expect(payloads[0]).toEqual(payloads[3]);
  expect(payloads.join('')).not.toMatch(/secret|2099|misafir1|3000|201|deniz|teras|Deluxe/);
  expect((await send('2 kişi toplam 3500 TL',true)).body.rooms).toEqual([]);
  await send('2 kişi').expect(200);
  await send('2 kişi').expect(429);
  expect(payloads).toHaveLength(6);
});

it('returns a recoverable error on provider failure',async () => {
  const send = await setup();
  vi.stubGlobal('fetch',async () => { throw new Error('offline'); });
  await send('iki kişi').expect(503);
});
