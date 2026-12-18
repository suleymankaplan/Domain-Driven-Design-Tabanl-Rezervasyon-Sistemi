import { config } from 'dotenv';
config({ path: '.env.local' });
import { randomBytes } from 'node:crypto';
import { createInMemoryContainer } from './container';
import { createApp } from './presentation/app';

const key = () => randomBytes(16).toString('base64url');
const keys = { misafir1: key(), misafir2: key(), resepsiyon: key() };
const container = createInMemoryContainer({ silentLogs: true, corsOrigin: 'http://localhost:' + (process.env.DEMO_UI_PORT || '5173') });
createApp(container, keys).listen(Number(process.env.DEMO_PORT) || 3001, '127.0.0.1', () => {
  console.info('Yerel demo · Geçici erişim anahtarları', keys);
});
