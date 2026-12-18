import { installAccess, Keys } from './access';
import { installAssistant } from './assistant';
import cors, { CorsOptions } from 'cors';
import express, { Express, Request, Response } from 'express';
import { AppContainer } from '../container';
import { asyncHandler } from './middleware/asyncHandler';
import { createErrorHandler } from './middleware/errorHandler';

function parseCorsOrigin(rawOrigin: string): CorsOptions['origin'] {
  const trimmed = rawOrigin.trim();
  if (!trimmed || trimmed === '*') {
    return '*';
  }

  const origins = trimmed
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  return origins.length === 1 ? origins[0] : origins;
}

function parseGuestCount(raw: unknown): number {
  if (typeof raw === 'number') {
    return raw;
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return Number(raw.trim());
  }
  return Number.NaN;
}

export function createApp(container: AppContainer, keys: Keys = {
  misafir1: process.env.GUEST_ONE_KEY,
  misafir2: process.env.GUEST_TWO_KEY,
  resepsiyon: process.env.STAFF_KEY
}): Express {
  const app = express();

  app.use(
    cors({
      origin: parseCorsOrigin(container.corsOrigin)
    })
  );
  app.use(express.json());
  installAccess(app, container, keys);
  installAssistant(app, container);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      storage: container.storageMode,
      timestamp: container.clock.now().toISOString()
    });
  });

  app.get('/api/pricing/demand', (_req: Request, res: Response) => {
    res.status(200).json({
      data: container.useCases.manageDemandLevel.get()
    });
  });

  app.put(
    '/api/pricing/demand',
    asyncHandler(async (req: Request, res: Response) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const updated = container.useCases.manageDemandLevel.set(body.level);
      res.status(200).json({ data: updated });
    })
  );

  app.get(
    '/api/rooms',
    asyncHandler(async (req: Request, res: Response) => {
      const checkIn =
        typeof req.query.checkIn === 'string' ? req.query.checkIn : undefined;
      const checkOut =
        typeof req.query.checkOut === 'string' ? req.query.checkOut : undefined;

      const rooms = await container.useCases.listRooms.execute({
        checkIn,
        checkOut
      });
      res.status(200).json({ data: rooms });
    })
  );

  app.get(
    '/api/reservations',
    asyncHandler(async (req: Request, res: Response) => {
      const status =
        typeof req.query.status === 'string' ? req.query.status : undefined;

      const reservations = await container.useCases.listReservations.execute({
        status, ownerId: res.locals.ownerId
      });
      res.status(200).json({ data: reservations });
    })
  );

  app.get(
    '/api/reservations/:id',
    asyncHandler(async (req: Request, res: Response) => {
      const reservation = await container.useCases.getReservation.execute(
        String(req.params.id)
      );
      res.status(200).json({ data: reservation });
    })
  );

  app.post(
    '/api/reservations',
    asyncHandler(async (req: Request, res: Response) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const reservation = await container.useCases.createReservation.execute({
        ownerId: res.locals.user,
        roomId: typeof body.roomId === 'string' ? body.roomId : '',
        guestName: typeof body.guestName === 'string' ? body.guestName : '',
        guestEmail: typeof body.guestEmail === 'string' ? body.guestEmail : '',
        guestPhone: typeof body.guestPhone === 'string' ? body.guestPhone : '',
        checkIn: typeof body.checkIn === 'string' ? body.checkIn : '',
        checkOut: typeof body.checkOut === 'string' ? body.checkOut : '',
        guestCount: parseGuestCount(body.guestCount)
      });

      res.status(201).json({ data: reservation });
    })
  );

  app.post(
    '/api/reservations/:id/cancel',
    asyncHandler(async (req: Request, res: Response) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const reason = typeof body.reason === 'string' ? body.reason : undefined;

      const reservation = await container.useCases.cancelReservation.execute({
        id: String(req.params.id),
        reason
      });

      res.status(200).json({ data: reservation });
    })
  );

  app.get(
    '/api/notifications',
    asyncHandler(async (_req: Request, res: Response) => {
      const notifications =
        await container.useCases.listNotifications.execute();
      const ownerId = res.locals.ownerId;
      if (!ownerId) {
        res.json({ data: notifications });
        return;
      }
      const owned = await container.useCases.listReservations.execute({ ownerId });
      const ids = new Set(owned.map(r => r.id));
      res.json({ data: notifications.filter(n => ids.has(n.reservationId)) });
    })
  );

  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'İstenen API uç noktası bulunamadı.'
      }
    });
  });

  app.use(createErrorHandler({ silent: container.silentLogs }));

  return app;
}
