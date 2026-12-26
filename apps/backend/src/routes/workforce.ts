import { Hono } from 'hono';
import { z } from 'zod';
import { and, desc, eq, sql } from 'drizzle-orm';
import { createDb } from '../db/client';
import { applications, auditLogs, businesses, jobs, jobAgreementAcceptances, moderationCases, notifications, shiftAssignments, shiftAttendance, workerAvailability, workerProfiles, workerReviews, workerServiceAreas, users } from '../db/schema';
import { requireAuth, type AuthUser } from '../middleware/auth';
import type { Env } from '../index';

const fail = (c: any, code: string, message: string, status = 400) => c.json({ error: { code, message } }, status as any);
const database = (c: any) => c.env.HYPERDRIVE?.connectionString;
const point = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180), accuracyM: z.number().min(0).max(1000), photoKey: z.string().min(8).max(500) });
const agreementVersion = 'quickgig-worker-v1';

export const workforceRoutes = new Hono<Env>()
  .use('*', requireAuth)

  // Worker profile, service areas and availability.
  .get('/me/profile', async c => {
    const u = c.get('authUser') as AuthUser; if (u.role !== 'worker') return fail(c,'FORBIDDEN','Worker account required',403);
    if (!database(c)) return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);
    try {
      const [profile]=await db.select().from(workerProfiles).where(eq(workerProfiles.userId,u.id)).limit(1);
      const areas=await db.select().from(workerServiceAreas).where(eq(workerServiceAreas.workerUserId,u.id));
      const availability=await db.select().from(workerAvailability).where(eq(workerAvailability.workerUserId,u.id)).orderBy(desc(workerAvailability.availableDate)).limit(30);
      return c.json({data:{profile:profile??null,serviceAreas:areas,availability}});
    } finally { await client.end(); }
  })
  .put('/me/profile', async c => {
    const u=c.get('authUser') as AuthUser; if(u.role!=='worker') return fail(c,'FORBIDDEN','Worker account required',403);
    const input=z.object({fullName:z.string().min(2).max(120).optional(),headline:z.string().max(140).optional(),bio:z.string().max(2000).optional(),skills:z.array(z.string().min(1).max(50)).max(30).optional(),languages:z.array(z.string().min(2).max(40)).max(12).optional(),city:z.string().min(2).max(80).optional(),serviceRadiusKm:z.number().int().min(1).max(100).optional(),hourlyRatePaise:z.number().int().min(5000).max(10000000).optional(),experienceYears:z.number().int().min(0).max(60).optional(),isAvailable:z.boolean().optional()}).safeParse(await c.req.json().catch(()=>null));
    if(!input.success)return fail(c,'VALIDATION_ERROR','Check worker profile details');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{
      const [row]=await db.insert(workerProfiles).values({userId:u.id,...input.data}).onConflictDoUpdate({target:workerProfiles.userId,set:{...input.data,updatedAt:new Date()}}).returning();
      if(input.data.fullName)await db.update(users).set({fullName:input.data.fullName}).where(eq(users.id,u.id));
      return c.json({data:row});
    }finally{await client.end();}
  })
  .put('/me/service-areas',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    const p=z.object({areas:z.array(z.object({areaName:z.string().min(2).max(120),city:z.string().min(2).max(80).default('Bengaluru'),latitude:z.number().min(-90).max(90).optional(),longitude:z.number().min(-180).max(180).optional()})).max(20)}).safeParse(await c.req.json().catch(()=>null));
    if(!p.success)return fail(c,'VALIDATION_ERROR','Invalid service areas');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{await db.delete(workerServiceAreas).where(eq(workerServiceAreas.workerUserId,u.id));if(p.data.areas.length)await db.insert(workerServiceAreas).values(p.data.areas.map(a=>({...a,workerUserId:u.id})));return c.json({data:{saved:p.data.areas.length}});}finally{await client.end();}
  })
  .put('/me/availability',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    const p=z.object({slots:z.array(z.object({availableDate:z.string().date(),startTime:z.string().regex(/^\\d{2}:\\d{2}$/),endTime:z.string().regex(/^\\d{2}:\\d{2}$/),isAvailable:z.boolean().default(true)})).max(60)}).safeParse(await c.req.json().catch(()=>null));
    if(!p.success)return fail(c,'VALIDATION_ERROR','Invalid availability slots');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{await db.delete(workerAvailability).where(eq(workerAvailability.workerUserId,u.id));if(p.data.slots.length)await db.insert(workerAvailability).values(p.data.slots.map(s=>({...s,workerUserId:u.id})));return c.json({data:{saved:p.data.slots.length}});}finally{await client.end();}
  })

  // A worker must accept the exact agreement version before applying.
  .post('/jobs/:id/agreement',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    const p=z.object({accepted:z.literal(true),agreementVersion:z.string().min(1).max(32)}).safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','Explicit agreement acceptance is required');if(p.data.agreementVersion!==agreementVersion)return fail(c,'AGREEMENT_VERSION_STALE','Please review and accept the latest worker agreement',409);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{
      const [job]=await db.select({id:jobs.id,status:jobs.status}).from(jobs).where(eq(jobs.id,c.req.param('id'))).limit(1);if(!job||job.status!=='published')return fail(c,'JOB_UNAVAILABLE','Job is not available',404);
      const [row]=await db.insert(jobAgreementAcceptances).values({jobId:job.id,workerUserId:u.id,agreementVersion:p.data.agreementVersion}).onConflictDoUpdate({target:[jobAgreementAcceptances.jobId,jobAgreementAcceptances.workerUserId],set:{agreementVersion:p.data.agreementVersion,acceptedAt:new Date()}}).returning();
      return c.json({data:row},201);
    }finally{await client.end();}
  })

  // Business dashboard and detailed applicant profiles.
  .get('/business/work-records',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{
      const rows=await db.select({assignment:shiftAssignments,job:jobs,worker:users,profile:workerProfiles,attendance:shiftAttendance,review:workerReviews})
        .from(shiftAssignments).innerJoin(jobs,eq(shiftAssignments.jobId,jobs.id))
        .innerJoin(businesses,eq(jobs.businessId,businesses.id))
        .innerJoin(users,eq(shiftAssignments.workerUserId,users.id))
        .leftJoin(workerProfiles,eq(workerProfiles.userId,users.id))
        .leftJoin(shiftAttendance,eq(shiftAttendance.assignmentId,shiftAssignments.id))
        .leftJoin(workerReviews,eq(workerReviews.assignmentId,shiftAssignments.id))
        .where(and(eq(businesses.ownerUserId,u.id),eq(shiftAssignments.status,'completed')))
        .orderBy(desc(jobs.startsAt)).limit(500);
      const approved=rows.filter(r=>r.attendance?.approvedAt);
      return c.json({data:{records:approved,totalCompleted:rows.length,verifiedCompleted:approved.length,totalApprovedMinutes:approved.reduce((n,r)=>n+(r.attendance?.approvedMinutes??0),0)}});
    }finally{await client.end();}
  })
  .get('/business/dashboard',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{
      const [biz]=await db.select().from(businesses).where(eq(businesses.ownerUserId,u.id)).limit(1);if(!biz)return c.json({data:{business:null,activeJobs:0,applicantsPending:0,confirmedWorkers:0,completedJobs:0}});
      const rows=await db.execute(sql`SELECT
        COUNT(DISTINCT j.id) FILTER (WHERE j.status IN ('published','filled','in_progress'))::int AS active_jobs,
        COUNT(DISTINCT a.id) FILTER (WHERE a.status IN ('pending','shortlisted'))::int AS applicants_pending,
        COUNT(DISTINCT sa.id) FILTER (WHERE sa.status IN ('assigned','confirmed','in_progress'))::int AS confirmed_workers,
        COUNT(DISTINCT j.id) FILTER (WHERE j.status='completed')::int AS completed_jobs
        FROM jobs j LEFT JOIN applications a ON a.job_id=j.id LEFT JOIN shift_assignments sa ON sa.job_id=j.id WHERE j.business_id=${biz.id}`);
      return c.json({data:{business:biz,...(rows[0] as any)}});
    }finally{await client.end();}
  })
  .get('/business/jobs/:id/applicants',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{
      const [job]=await db.select({id:jobs.id,businessOwner:businesses.ownerUserId}).from(jobs).innerJoin(businesses,eq(jobs.businessId,businesses.id)).where(eq(jobs.id,c.req.param('id'))).limit(1);
      if(!job)return fail(c,'NOT_FOUND','Job not found',404);if(job.businessOwner!==u.id)return fail(c,'FORBIDDEN','You do not own this job',403);
      const rows=await db.select({application:applications,worker:users,profile:workerProfiles}).from(applications).innerJoin(users,eq(applications.workerUserId,users.id)).leftJoin(workerProfiles,eq(workerProfiles.userId,users.id)).where(eq(applications.jobId,job.id)).orderBy(desc(applications.createdAt));
      return c.json({data:rows.map(r=>({application:r.application,worker:{id:r.worker.id,fullName:r.worker.fullName},profile:r.profile}))});
    }finally{await client.end();}
  })

  // Worker shift list and business shift attendance view.
  .get('/me/assignments',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{
      const rows=await db.select({assignment:shiftAssignments,job:jobs,attendance:shiftAttendance}).from(shiftAssignments).innerJoin(jobs,eq(shiftAssignments.jobId,jobs.id)).leftJoin(shiftAttendance,eq(shiftAttendance.assignmentId,shiftAssignments.id)).where(eq(shiftAssignments.workerUserId,u.id)).orderBy(desc(jobs.startsAt));
      return c.json({data:rows});
    }finally{await client.end();}
  })
  .get('/business/jobs/:id/shifts',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{
      const [job]=await db.select({id:jobs.id,owner:businesses.ownerUserId}).from(jobs).innerJoin(businesses,eq(jobs.businessId,businesses.id)).where(eq(jobs.id,c.req.param('id'))).limit(1);
      if(!job)return fail(c,'NOT_FOUND','Job not found',404);if(job.owner!==u.id)return fail(c,'FORBIDDEN','You do not own this job',403);
      const rows=await db.select({assignment:shiftAssignments,worker:users,profile:workerProfiles,attendance:shiftAttendance}).from(shiftAssignments).innerJoin(users,eq(users.id,shiftAssignments.workerUserId)).leftJoin(workerProfiles,eq(workerProfiles.userId,users.id)).leftJoin(shiftAttendance,eq(shiftAttendance.assignmentId,shiftAssignments.id)).where(eq(shiftAssignments.jobId,job.id));
      return c.json({data:rows});
    }finally{await client.end();}
  })

  // R2 upload is scoped to the authenticated worker's assigned shift.
  .post('/assignments/:id/attendance-photo',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    if(!c.env.MEDIA_BUCKET)return fail(c,'MEDIA_NOT_CONFIGURED','Attendance photo storage is not configured',503);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{
      const [assignment]=await db.select().from(shiftAssignments).where(and(eq(shiftAssignments.id,c.req.param('id')),eq(shiftAssignments.workerUserId,u.id))).limit(1);
      if(!assignment)return fail(c,'NOT_FOUND','Assigned shift not found',404);
      const body=await c.req.parseBody();const file=body.file;
      if(!(file instanceof File))return fail(c,'VALIDATION_ERROR','Attach an image file');
      if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)return fail(c,'INVALID_FILE','Use JPG, PNG or WebP up to 5 MB');
      const key='attendance/'+u.id+'/'+assignment.id+'/'+crypto.randomUUID()+'.'+(file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg');
      await c.env.MEDIA_BUCKET.put(key,file.stream(),{httpMetadata:{contentType:file.type},customMetadata:{workerUserId:u.id,assignmentId:assignment.id}});
      return c.json({data:{photoKey:key}},201);
    }finally{await client.end();}
  })

  .post('/assignments/:id/check-in',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    const p=point.safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','GPS, accuracy and uploaded arrival photo are required');
    if(!p.data.photoKey.startsWith('attendance/'+u.id+'/'+c.req.param('id')+'/'))return fail(c,'INVALID_EVIDENCE','Photo does not belong to this worker or assigned shift');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{
      const [row]=await db.execute(sql`SELECT sa.id AS assignment_id, j.id AS job_id, j.starts_at, j.ends_at, j.attendance_radius_meters,
        ST_DWithin(j.location,ST_SetSRID(ST_MakePoint(${p.data.longitude},${p.data.latitude}),4326)::geography,j.attendance_radius_meters) AS inside
        FROM shift_assignments sa JOIN jobs j ON j.id=sa.job_id
        WHERE sa.id=${c.req.param('id')} AND sa.worker_user_id=${u.id} AND sa.status IN ('assigned','confirmed') LIMIT 1`) as any[];
      if(!row)return fail(c,'NOT_FOUND','Active shift assignment not found',404);
      const now=Date.now(),start=new Date(row.starts_at).getTime(),end=new Date(row.ends_at).getTime();
      if(now<start-3*60*60*1000||now>end)return fail(c,'OUTSIDE_SHIFT_WINDOW','Check-in is available from 3 hours before shift start until shift end',409);
      if(p.data.accuracyM>100)return fail(c,'GPS_ACCURACY_LOW','Improve GPS accuracy and try again',422);
      if(!row.inside)return fail(c,'OUTSIDE_GEOFENCE','You must be at the job venue to check in',422);
      const [attendance]=await db.insert(shiftAttendance).values({assignmentId:row.assignment_id,checkInAt:new Date(),checkInLat:p.data.latitude,checkInLng:p.data.longitude,checkInAccuracyM:p.data.accuracyM,checkInPhotoKey:p.data.photoKey}).onConflictDoNothing().returning();
      if(!attendance)return fail(c,'ALREADY_CHECKED_IN','Check-in already exists',409);
      await db.update(shiftAssignments).set({status:'in_progress'}).where(eq(shiftAssignments.id,row.assignment_id));await db.update(jobs).set({status:'in_progress'}).where(eq(jobs.id,row.job_id));
      await db.insert(auditLogs).values({actorUserId:u.id,action:'attendance.check_in',entityType:'shift_assignment',entityId:row.assignment_id,metadata:{accuracyM:p.data.accuracyM}});
      return c.json({data:attendance},201);
    }finally{await client.end();}
  })
  .post('/assignments/:id/check-out',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    const p=point.safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','GPS, accuracy and departure photo are required');
    if(!p.data.photoKey.startsWith('attendance/'+u.id+'/'))return fail(c,'INVALID_EVIDENCE','Photo does not belong to this worker');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{
      const [row]=await db.select({attendance:shiftAttendance,assignment:shiftAssignments}).from(shiftAttendance).innerJoin(shiftAssignments,eq(shiftAttendance.assignmentId,shiftAssignments.id)).where(and(eq(shiftAssignments.id,c.req.param('id')),eq(shiftAssignments.workerUserId,u.id))).limit(1);
      if(!row||!row.attendance.checkInAt)return fail(c,'CHECK_IN_REQUIRED','Check in before checking out',409);
      if(row.attendance.checkOutAt)return fail(c,'ALREADY_CHECKED_OUT','Check-out already recorded',409);
      if(p.data.accuracyM>100)return fail(c,'GPS_ACCURACY_LOW','Improve GPS accuracy and try again',422);
      const geo=await db.execute(sql`SELECT ST_DWithin(j.location,ST_SetSRID(ST_MakePoint(${p.data.longitude},${p.data.latitude}),4326)::geography,j.attendance_radius_meters) AS inside FROM shift_assignments sa JOIN jobs j ON j.id=sa.job_id WHERE sa.id=${c.req.param('id')} LIMIT 1`);
      if(!(geo[0] as any)?.inside)return fail(c,'OUTSIDE_GEOFENCE','Check-out must be recorded at the assigned venue',422);
      const [updated]=await db.update(shiftAttendance).set({checkOutAt:new Date(),checkOutLat:p.data.latitude,checkOutLng:p.data.longitude,checkOutAccuracyM:p.data.accuracyM,checkOutPhotoKey:p.data.photoKey,updatedAt:new Date()}).where(eq(shiftAttendance.id,row.attendance.id)).returning();
      await db.update(shiftAssignments).set({status:'completed'}).where(eq(shiftAssignments.id,c.req.param('id')));
      await db.insert(auditLogs).values({actorUserId:u.id,action:'attendance.check_out',entityType:'shift_assignment',entityId:c.req.param('id'),metadata:{accuracyM:p.data.accuracyM}});
      return c.json({data:updated});
    }finally{await client.end();}
  })
  .post('/business/assignments/:id/approve-attendance',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    const p=z.object({approvedMinutes:z.number().int().min(1).max(24*60),exceptionReason:z.string().max(1000).optional()}).safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','Provide approved minutes');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{
      const [row]=await db.select({attendance:shiftAttendance,job:jobs,owner:businesses.ownerUserId}).from(shiftAttendance).innerJoin(shiftAssignments,eq(shiftAttendance.assignmentId,shiftAssignments.id)).innerJoin(jobs,eq(shiftAssignments.jobId,jobs.id)).innerJoin(businesses,eq(jobs.businessId,businesses.id)).where(eq(shiftAssignments.id,c.req.param('id'))).limit(1);
      if(!row)return fail(c,'NOT_FOUND','Attendance not found',404);if(row.owner!==u.id)return fail(c,'FORBIDDEN','You do not own this shift',403);
      if(!row.attendance.checkInAt||!row.attendance.checkOutAt)return fail(c,'ATTENDANCE_INCOMPLETE','Worker must check in and out first',409);
      const [updated]=await db.update(shiftAttendance).set({approvedAt:new Date(),approvedBy:u.id,approvedMinutes:p.data.approvedMinutes,exceptionReason:p.data.exceptionReason??null,updatedAt:new Date()}).where(eq(shiftAttendance.id,row.attendance.id)).returning();
      await db.insert(auditLogs).values({actorUserId:u.id,action:'attendance.approve',entityType:'shift_assignment',entityId:c.req.param('id'),metadata:{approvedMinutes:p.data.approvedMinutes}});
      return c.json({data:updated});
    }finally{await client.end();}
  })

  // Only a business owner may review a worker after the assigned shift is completed.
  .post('/business/assignments/:id/review',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    const p=z.object({rating:z.number().int().min(1).max(5),tags:z.array(z.string().max(40)).max(10).default([]),comment:z.string().max(1000).optional()}).safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','Rating must be between 1 and 5');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{
      const [row]=await db.select({assignment:shiftAssignments,owner:businesses.ownerUserId,attendance:shiftAttendance}).from(shiftAssignments).innerJoin(jobs,eq(shiftAssignments.jobId,jobs.id)).innerJoin(businesses,eq(jobs.businessId,businesses.id)).leftJoin(shiftAttendance,eq(shiftAttendance.assignmentId,shiftAssignments.id)).where(eq(shiftAssignments.id,c.req.param('id'))).limit(1);
      if(!row)return fail(c,'NOT_FOUND','Shift not found',404);if(row.owner!==u.id)return fail(c,'FORBIDDEN','You do not own this shift',403);
      if(row.assignment.status!=='completed'||!row.attendance?.approvedAt)return fail(c,'SHIFT_NOT_APPROVED','Approve attendance before reviewing',409);
      const [review]=await db.insert(workerReviews).values({assignmentId:row.assignment.id,reviewerUserId:u.id,workerUserId:row.assignment.workerUserId,...p.data}).onConflictDoNothing().returning();
      if(!review)return fail(c,'ALREADY_REVIEWED','This shift has already been reviewed',409);
      await db.insert(auditLogs).values({actorUserId:u.id,action:'worker.review',entityType:'shift_assignment',entityId:row.assignment.id});
      return c.json({data:review},201);
    }finally{await client.end();}
  })
  .get('/me/work-history',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{
      const rows=await db.select({assignment:shiftAssignments,job:jobs,attendance:shiftAttendance,review:workerReviews})
        .from(shiftAssignments).innerJoin(jobs,eq(shiftAssignments.jobId,jobs.id))
        .leftJoin(shiftAttendance,eq(shiftAttendance.assignmentId,shiftAssignments.id))
        .leftJoin(workerReviews,eq(workerReviews.assignmentId,shiftAssignments.id))
        .where(and(eq(shiftAssignments.workerUserId,u.id),eq(shiftAssignments.status,'completed')))
        .orderBy(desc(jobs.startsAt)).limit(250);
      const approved=rows.filter(r=>r.attendance?.approvedAt);
      return c.json({data:{records:approved,totalCompleted:rows.length,verifiedCompleted:approved.length,totalApprovedMinutes:approved.reduce((n,r)=>n+(r.attendance?.approvedMinutes??0),0)}});
    }finally{await client.end();}
  })
  .get('/me/reviews',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{const reviews=await db.select().from(workerReviews).where(eq(workerReviews.workerUserId,u.id)).orderBy(desc(workerReviews.createdAt));const completed=await db.select().from(shiftAssignments).where(and(eq(shiftAssignments.workerUserId,u.id),eq(shiftAssignments.status,'completed')));const avg=reviews.length?reviews.reduce((n,r)=>n+r.rating,0)/reviews.length:0;const count=completed.length;const tier=count>=50&&avg>=4.8?{name:'Gold',next:'Gold',target:50}:count>=20&&avg>=4.5?{name:'Silver',next:'Gold',target:50}:count>=5&&avg>=4?{name:'Bronze',next:'Silver',target:20}:{name:'Newcomer',next:'Bronze',target:5};return c.json({data:{averageRating:Number(avg.toFixed(2)),total:reviews.length,completedShifts:count,tier:{...tier,progress:Math.min(100,Math.round(count/tier.target*100))},reviews}});}finally{await client.end();}
  })

  // In-app notifications and user-submitted moderation cases.
  .get('/me/notifications',async c=>{
    const u=c.get('authUser') as AuthUser;if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{return c.json({data:await db.select().from(notifications).where(eq(notifications.userId,u.id)).orderBy(desc(notifications.createdAt)).limit(100)});}finally{await client.end();}
  })
  .patch('/me/notifications/:id/read',async c=>{
    const u=c.get('authUser') as AuthUser;if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{const [row]=await db.update(notifications).set({readAt:new Date()}).where(and(eq(notifications.id,c.req.param('id')),eq(notifications.userId,u.id))).returning();return row?c.json({data:row}):fail(c,'NOT_FOUND','Notification not found',404);}finally{await client.end();}
  })
  .post('/reports',async c=>{
    const u=c.get('authUser') as AuthUser;const p=z.object({subjectType:z.enum(['worker','business','job','attendance']),subjectId:z.string().uuid(),reason:z.string().min(3).max(80),description:z.string().max(2000).optional()}).safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','Provide a valid report');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{const [row]=await db.insert(moderationCases).values({reporterUserId:u.id,...p.data}).returning();return c.json({data:row},201);}finally{await client.end();}
  })
  .get('/admin/moderation',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='platform_admin')return fail(c,'FORBIDDEN','Platform admin required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{return c.json({data:await db.select().from(moderationCases).where(eq(moderationCases.status,'open')).orderBy(desc(moderationCases.createdAt)).limit(100)});}finally{await client.end();}
  })
  .patch('/admin/moderation/:id',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='platform_admin')return fail(c,'FORBIDDEN','Platform admin required',403);
    const p=z.object({status:z.enum(['under_review','resolved','dismissed']),resolution:z.string().max(2000).optional()}).safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','Invalid moderation decision');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{const [row]=await db.update(moderationCases).set({...p.data,reviewedBy:u.id,updatedAt:new Date()}).where(eq(moderationCases.id,c.req.param('id'))).returning();if(!row)return fail(c,'NOT_FOUND','Case not found',404);await db.insert(auditLogs).values({actorUserId:u.id,action:'moderation.update',entityType:'moderation_case',entityId:row.id,metadata:p.data});return c.json({data:row});}finally{await client.end();}
  })
  .get('/business/profile',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{const [row]=await db.select().from(businesses).where(eq(businesses.ownerUserId,u.id)).limit(1);return c.json({data:row??null});}finally{await client.end();}
  })
  .put('/business/profile',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    const p=z.object({name:z.string().min(2).max(160),description:z.string().max(3000).optional(),city:z.string().min(2).max(80).default('Bengaluru'),phone:z.preprocess(v=>v===''?undefined:v,z.string().regex(/^\\+?[1-9]\\d{7,14}$/).optional()),email:z.preprocess(v=>v===''?undefined:v,z.string().email().max(254).optional()),address:z.string().max(1000).optional(),category:z.string().max(80).optional(),website:z.preprocess(v=>v===''?undefined:v,z.string().url().max(255).optional())}).safeParse(await c.req.json().catch(()=>null));
    if(!p.success)return fail(c,'VALIDATION_ERROR','Check business profile details');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{const [existing]=await db.select().from(businesses).where(eq(businesses.ownerUserId,u.id)).limit(1);const [row]=existing?await db.update(businesses).set({...p.data,updatedAt:new Date()}).where(eq(businesses.id,existing.id)).returning():await db.insert(businesses).values({ownerUserId:u.id,...p.data}).returning();return c.json({data:row});}finally{await client.end();}
  })
  .patch('/business/jobs/:id',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    const p=z.object({status:z.enum(['draft','published','cancelled']),title:z.string().min(3).max(160).optional(),description:z.string().min(20).max(5000).optional(),reportingInstructions:z.string().max(2000).optional(),dressCode:z.string().max(500).optional(),mealsProvided:z.boolean().optional(),transportProvided:z.boolean().optional()}).safeParse(await c.req.json().catch(()=>null));
    if(!p.success)return fail(c,'VALIDATION_ERROR','Invalid job update');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{const [row]=await db.select({job:jobs,owner:businesses.ownerUserId}).from(jobs).innerJoin(businesses,eq(jobs.businessId,businesses.id)).where(eq(jobs.id,c.req.param('id'))).limit(1);if(!row)return fail(c,'NOT_FOUND','Job not found',404);if(row.owner!==u.id)return fail(c,'FORBIDDEN','You do not own this job',403);if(row.job.status==='completed'||row.job.status==='filled'&&p.data.status==='draft')return fail(c,'INVALID_TRANSITION','This job cannot be moved to that status',409);const [updated]=await db.update(jobs).set({...p.data}).where(eq(jobs.id,row.job.id)).returning();if(p.data.status==='cancelled'){const assigned=await db.select({workerUserId:shiftAssignments.workerUserId}).from(shiftAssignments).where(eq(shiftAssignments.jobId,row.job.id));await db.update(shiftAssignments).set({status:'cancelled'}).where(and(eq(shiftAssignments.jobId,row.job.id),eq(shiftAssignments.status,'assigned')));if(assigned.length)await db.insert(notifications).values(assigned.map(a=>({userId:a.workerUserId,type:'job.cancelled',title:'Shift cancelled',body:'A business has cancelled a shift you were assigned to.',data:{jobId:row.job.id}})));}await db.insert(auditLogs).values({actorUserId:u.id,action:'job.update',entityType:'job',entityId:row.job.id,metadata:p.data});return c.json({data:updated});}finally{await client.end();}
  })
  .post('/business/jobs/:id/complete',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{
      const [job]=await db.select({job:jobs,owner:businesses.ownerUserId}).from(jobs).innerJoin(businesses,eq(jobs.businessId,businesses.id)).where(eq(jobs.id,c.req.param('id'))).limit(1);
      if(!job)return fail(c,'NOT_FOUND','Job not found',404);if(job.owner!==u.id)return fail(c,'FORBIDDEN','You do not own this job',403);
      const totals=await db.execute(sql`SELECT COUNT(sa.id)::int AS total, COUNT(sa.id) FILTER (WHERE sa.status='completed')::int AS completed, COUNT(sa.id) FILTER (WHERE sa.status='completed' AND att.approved_at IS NOT NULL)::int AS approved FROM shift_assignments sa LEFT JOIN shift_attendance att ON att.assignment_id=sa.id WHERE sa.job_id=${job.job.id}`);
      const t=totals[0] as any;if(Number(t?.total??0)===0||Number(t?.total)!==Number(t?.completed)||Number(t?.total)!==Number(t?.approved))return fail(c,'SHIFTS_NOT_APPROVED','Every assigned worker must complete the shift and have attendance approved',409);
      const [updated]=await db.update(jobs).set({status:'completed'}).where(eq(jobs.id,job.job.id)).returning();
      await db.insert(auditLogs).values({actorUserId:u.id,action:'job.complete',entityType:'job',entityId:job.job.id});
      return c.json({data:updated});
    }finally{await client.end();}
  })
  .get('/admin/overview',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='platform_admin')return fail(c,'FORBIDDEN','Platform admin required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{const rows=await db.execute(sql`SELECT (SELECT COUNT(*)::int FROM users WHERE role='worker') AS workers,(SELECT COUNT(*)::int FROM users WHERE role='business') AS businesses,(SELECT COUNT(*)::int FROM jobs) AS jobs,(SELECT COUNT(*)::int FROM jobs WHERE status='published') AS published_jobs,(SELECT COUNT(*)::int FROM moderation_cases WHERE status='open') AS open_reports,(SELECT COUNT(*)::int FROM businesses WHERE verification_status='pending') AS pending_business_verification,(SELECT COUNT(*)::int FROM worker_profiles WHERE verification_status='pending') AS pending_worker_verification`);return c.json({data:rows[0]});}finally{await client.end();}
  })
  .get('/admin/businesses',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='platform_admin')return fail(c,'FORBIDDEN','Platform admin required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{return c.json({data:await db.select().from(businesses).orderBy(desc(businesses.createdAt)).limit(200)});}finally{await client.end();}
  })
  .patch('/admin/businesses/:id/verification',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='platform_admin')return fail(c,'FORBIDDEN','Platform admin required',403);
    const p=z.object({status:z.enum(['pending','verified','rejected']),notes:z.string().max(2000).optional()}).safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','Invalid verification decision');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{const [row]=await db.update(businesses).set({verificationStatus:p.data.status,verificationNotes:p.data.notes??null,updatedAt:new Date()}).where(eq(businesses.id,c.req.param('id'))).returning();if(!row)return fail(c,'NOT_FOUND','Business not found',404);await db.insert(auditLogs).values({actorUserId:u.id,action:'business.verify',entityType:'business',entityId:row.id,metadata:{status:p.data.status}});return c.json({data:row});}finally{await client.end();}
  })
  .get('/admin/workers',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='platform_admin')return fail(c,'FORBIDDEN','Platform admin required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{return c.json({data:await db.select({user:users,profile:workerProfiles}).from(users).leftJoin(workerProfiles,eq(workerProfiles.userId,users.id)).where(eq(users.role,'worker')).orderBy(desc(users.createdAt)).limit(200)});}finally{await client.end();}
  })
  .patch('/admin/workers/:id/verification',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='platform_admin')return fail(c,'FORBIDDEN','Platform admin required',403);
    const p=z.object({status:z.enum(['pending','verified','rejected'])}).safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','Invalid verification decision');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const {db,client}=createDb(database(c)!);try{const [row]=await db.update(workerProfiles).set({verificationStatus:p.data.status,updatedAt:new Date()}).where(eq(workerProfiles.userId,c.req.param('id'))).returning();if(!row)return fail(c,'NOT_FOUND','Worker profile not found',404);await db.insert(auditLogs).values({actorUserId:u.id,action:'worker.verify',entityType:'worker',entityId:row.userId,metadata:{status:p.data.status}});return c.json({data:row});}finally{await client.end();}
  });
