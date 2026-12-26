import {Hono} from 'hono';
import {CATEGORIES} from '@quickgig/shared';
import type {Env} from '../index';
import {authRoutes} from './auth';
import {marketplaceRoutes} from './marketplace';
import {workforceRoutes} from './workforce';
export const v1Routes=new Hono<Env>()
.get('/',c=>c.json({name:'QuickGig API',version:'v1',status:'ready'}))
.get('/categories',c=>c.json({data:CATEGORIES}))
.get('/legal/privacy-policy',c=>c.json({data:{version:'1.0',url:'https://quickgig.in/privacy',updatedAt:'2025-01-01'}}))
.get('/legal/terms',c=>c.json({data:{version:'1.0',url:'https://quickgig.in/terms',updatedAt:'2025-01-01'}}))
.route('/auth',authRoutes).route('/',marketplaceRoutes).route('/',workforceRoutes);
