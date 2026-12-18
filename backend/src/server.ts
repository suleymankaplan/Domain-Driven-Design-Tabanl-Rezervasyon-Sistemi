import { config } from 'dotenv';
import { createAppContainer } from './container';
import { createApp } from './presentation/app';

config({ path: ['.env.local', '.env'] });

async function bootstrap(): Promise<void> {
  const port = Number(process.env.PORT) || 3001;
  const container = await createAppContainer({ silentLogs: process.env.NODE_ENV === 'production' });
  const app = createApp(container);

  const server = app.listen(port, () => {
    console.info(
      `[DDD Hotel Reservation API] Listening on port ${port} (storage: ${container.storageMode})`
    );
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.info(`[DDD Hotel Reservation API] ${signal} received, shutting down...`);
    server.close(async () => {
      await container.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

bootstrap().catch((error) => {
  console.error('[DDD Hotel Reservation API] Failed to start server:', error);
  process.exit(1);
});
