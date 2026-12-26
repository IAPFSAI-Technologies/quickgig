import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import * as schema from './schema';
export function createDb(url:string){const client=postgres(url,{max:5,idle_timeout:20,connect_timeout:10,prepare:false});return{db:drizzle(client,{schema}),client};}
