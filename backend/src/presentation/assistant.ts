import type { Express } from 'express';
import type { AppContainer } from '../container';
import { asyncHandler } from './middleware/asyncHandler';

const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 6;

export function installAssistant(app: Express, container: AppContainer) {
  const attempts = new Map<string, number[]>();

  app.post(
    '/api/assistant',
    asyncHandler(async (req, res) => {
      const { user, token } = res.locals;
      const { message, checkIn, checkOut, reset } = req.body ?? {};

      if (
        typeof message !== 'string' ||
        !message.trim() ||
        message.length > 320 ||
        typeof checkIn !== 'string' ||
        typeof checkOut !== 'string'
      ) {
        res.status(400).json({
          error: {
            code: 'INVALID_QUERY',
            message: 'Tarihleri ve mesajı kontrol edin.'
          }
        });
        return;
      }

      const now = Date.now();
      for (const [key, timestamps] of attempts) {
        const active = timestamps.filter((t) => now - t < RATE_WINDOW_MS);
        if (active.length === 0) {
          attempts.delete(key);
        } else {
          attempts.set(key, active);
        }
      }

      const userTimes = attempts.get(user) ?? [];
      if (userTimes.length >= MAX_REQUESTS_PER_WINDOW) {
        res.status(429).json({
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message:
              'Çok hızlı istek gönderdiniz. Lütfen bir dakika bekleyip tekrar deneyin.'
          }
        });
        return;
      }
      attempts.set(user, [...userTimes, now]);

      const suggestion = await container.useCases.suggestRooms.execute({
        userId: user,
        sessionToken: token,
        message: message.trim(),
        checkIn,
        checkOut,
        reset: Boolean(reset)
      });

      res.status(200).json(suggestion);
    })
  );
}
