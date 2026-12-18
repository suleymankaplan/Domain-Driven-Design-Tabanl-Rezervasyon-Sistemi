import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Express, RequestHandler } from 'express';
import type { AppContainer } from '../container';
import { asyncHandler } from './middleware/asyncHandler';

export type Keys = Partial<Record<'misafir1' | 'misafir2' | 'resepsiyon', string>>;

export function installAccess(app: Express, container: AppContainer, keys: Keys) {
  const sessions = new Map<string, { user: string; until: number }>();
  app.post('/api/login', (req, res) => {
    const { user, password } = req.body ?? {};
    const key = typeof user === 'string' && Object.hasOwn(keys, user)
      ? keys[user as keyof Keys] : undefined;
    if (!key || key.length < 16 || typeof password !== 'string' ||
        Buffer.byteLength(password) !== Buffer.byteLength(key) ||
        !timingSafeEqual(Buffer.from(password), Buffer.from(key))) {
      res.status(401).json({ error: { code: 'LOGIN_FAILED', message: 'Hesap veya erişim anahtarı hatalı.' } });
      return;
    }
    for (const [id, session] of sessions) {
      if (session.until <= Date.now() || session.user === user) sessions.delete(id);
    }
    const token = randomBytes(32).toString('hex');
    sessions.set(token, { user, until: Date.now() + 3600000 });
    res.set('Cache-Control', 'no-store').json({ user, token });
  });

  const requireSession: RequestHandler = (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const token = req.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] ?? '';
    const session = sessions.get(token);
    if (!session || session.until <= Date.now()) {
      res.status(401).json({ error: { code: 'LOGIN_REQUIRED', message: 'Tekrar giriş yapın.' } });
      return;
    }
    res.locals.token = token;
    res.locals.user = session.user;
    res.locals.ownerId = session.user === 'resepsiyon' ? undefined : session.user;
    next();
  };

  app.use(['/api/reservations', '/api/notifications', '/api/logout', '/api/assistant'], requireSession);
  app.put('/api/pricing/demand', requireSession, (_req, res, next) => {
    if (res.locals.user !== 'resepsiyon') {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Talep seviyesini yalnızca resepsiyon değiştirebilir.'
        }
      });
      return;
    }
    next();
  });
  app.post('/api/logout', (_req, res) => {
    sessions.delete(res.locals.token);
    res.sendStatus(204);
  });
  app.use('/api/reservations/:id', asyncHandler(async (req, res, next) => {
    if (res.locals.ownerId) {
      const record = await container.repositories.reservations.findById(String(req.params.id));
      if (record?.ownerId !== res.locals.ownerId) {
        res.status(404).json({ error: { code: 'RESERVATION_NOT_FOUND', message: 'Rezervasyon bulunamadı.' } });
        return;
      }
    }
    next();
  }));
}
