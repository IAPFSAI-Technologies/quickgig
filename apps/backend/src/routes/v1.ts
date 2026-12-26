import {Hono} from 'hono';
import type {Env} from '../index';
import {authRoutes} from './auth';
import {marketplaceRoutes} from './marketplace';
import {operationsRoutes} from './operations';
import {workforceRoutes} from './workforce';
export const v1Routes=new Hono<Env>()
.get('/',c=>c.json({name:'QuickGig API',version:'v1',status:'ready'}))
.get('/categories',c=>c.json({data:[{id:'events',name:'Events'},{id:'hospitality',name:'Hospitality'},{id:'cleaning',name:'Cleaning'},{id:'warehouse',name:'Warehouse'},{id:'delivery',name:'Delivery'},{id:'retail',name:'Retail'},{id:'other',name:'Other'}]}))
.route('/auth',authRoutes).route('/',marketplaceRoutes).route('/',workforceRoutes).route('/',operationsRoutes);
