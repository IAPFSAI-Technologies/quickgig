import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from './schema';

// One postgres/drizzle pair per connection string, cached for the lifetime of
// this Cloudflare isolate. Creating (and ending) a client per request churns
// connections on every endpoint; the module-level cache keeps a pooled client
// alive instead. `client` stays available for raw SQL transactions.
function create(url: string) {
  const client = postgres(url, { max: 5, idle_timeout: 20, connect_timeout: 10, prepare: false });
  return { db: drizzle(client, { schema }), client };
}

const cache = new Map<string, ReturnType<typeof create>>();

export function getDb(url: string) {
  let entry = cache.get(url);
  if (!entry) {
    entry = create(url);
    cache.set(url, entry);
  }
  return entry;
}
