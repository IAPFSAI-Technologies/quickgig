import { Hono } from 'hono';
import type { Env } from '../index';

export const healthRoutes = new Hono<Env>().get('/', (c) =>
  c.json({
    status: 'ok',
    service: 'quickgig-api',
    environment: c.env.APP_ENV ?? 'development',
    timestamp: new Date().toISOString(),
  }),
);
