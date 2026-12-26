import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { healthRoutes } from './routes/health';
import { v1Routes } from './routes/v1';

export type Env = {
  Bindings: {
    APP_ENV?: string;
    ALLOWED_ORIGINS?: string;
    HYPERDRIVE?: Hyperdrive;
  };
};

const app = new Hono<Env>().basePath('/api');

app.use('*', logger());
app.use(
  '*',
  cors({
    origin: (origin, c) => {
      // Native clients and server-to-server requests do not send an Origin header.
      if (!origin) return '*';

      const configuredOrigins = (c.env.ALLOWED_ORIGINS ?? '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);

      const isLocalDevelopmentOrigin =
        c.env.APP_ENV !== 'production' &&
        /^https?:\\/\\/(localhost|127\\.0\\.0\\.1)(:\\d+)?$/.test(origin);

      if (configuredOrigins.includes(origin) || isLocalDevelopmentOrigin) {
        return origin;
      }

      return '';
    },
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
    maxAge: 86400,
  }),
);

app.route('/health', healthRoutes);
app.route('/v1', v1Routes);

app.notFound((c) =>
  c.json({ error: { code: 'NOT_FOUND', message: 'Route not found' } }, 404),
);

app.onError((error, c) => {
  console.error('Unhandled API error', error);
  return c.json(
    { error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' } },
    500,
  );
});

export default app;
