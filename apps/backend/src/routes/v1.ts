import { Hono } from 'hono';
import type { Env } from '../index';

export const v1Routes = new Hono<Env>()
  .get('/', (c) => c.json({ name: 'QuickGig API', version: 'v1' }))
  .get('/categories', (c) => c.json({ data: [
    { id: 'events', name: 'Events' },
    { id: 'hospitality', name: 'Hospitality' },
    { id: 'cleaning', name: 'Cleaning' },
    { id: 'warehouse', name: 'Warehouse' },
    { id: 'delivery', name: 'Delivery' },
    { id: 'retail', name: 'Retail' },
    { id: 'other', name: 'Other' },
  ] }));
