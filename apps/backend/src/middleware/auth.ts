import {createMiddleware} from 'hono/factory';
import {verify} from 'hono/jwt';
import type {Env} from '../index';
export type AuthUser={id:string;role:'worker'|'business'|'platform_admin'};
export const requireAuth=createMiddleware<Env>(async(c,next)=>{const h=c.req.header('Authorization');const token=h?.startsWith('Bearer ')?h.slice(7):'';if(!token||!c.env.JWT_SECRET)return c.json({error:{code:'UNAUTHORIZED',message:'Sign in to continue'}},401);try{const p=await verify(token,c.env.JWT_SECRET,'HS256');if(typeof p.sub!=='string'||!['worker','business','platform_admin'].includes(String(p.role)))throw new Error('bad claims');c.set('authUser',{id:p.sub,role:p.role as AuthUser['role']});await next();}catch{return c.json({error:{code:'UNAUTHORIZED',message:'Session is invalid or expired'}},401);}});
