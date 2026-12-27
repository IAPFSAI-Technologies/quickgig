import { Hono } from 'hono';
import { z } from 'zod';
import { and, desc, eq, sql } from 'drizzle-orm';
import { AGREEMENT_VERSION } from '@quickgig/shared';
import { getDb } from '../db/client';
import { applications, auditLogs, businesses, jobs, jobAgreementAcceptances, moderationCases, notifications, pushTokens, shiftAssignments, shiftAttendance, workerAvailability, workerProfiles, workerReviews, workerServiceAreas, users } from '../db/schema';
import { requireAuth, type AuthUser } from '../middleware/auth';
import { attendanceDecision, attendanceStatusFor } from '../lib/geofence';
import { computeTier } from '../lib/tier';
import { optionalCoordinate } from '../lib/job-input';
import { sendPushNotification } from '../lib/push';
import type { Env } from '../index';

const fail = (c: any, code: string, message: string, status = 400) => c.json({ error: { code, message } }, status as any);
const database = (c: any) => c.env.HYPERDRIVE?.connectionString;
const point = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180), accuracyM: z.number().min(0).max(1000), photoKey: z.string().min(8).max(500) });

export const workforceRoutes = new Hono<Env>()
  .use('*', requireAuth)

  // Worker profile, service areas and availability.
  .get('/me/profile', async c => {
    const u = c.get('authUser') as AuthUser; if (u.role !== 'worker') return fail(c,'FORBIDDEN','Worker account required',403);
    if (!database(c)) return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db = getDb(database(c)!).db;
    const [profile]=await db.select().from(workerProfiles).where(eq(workerProfiles.userId,u.id)).limit(1);
    const areas=await db.select().from(workerServiceAreas).where(eq(workerServiceAreas.workerUserId,u.id));
    const availability=await db.select().from(workerAvailability).where(eq(workerAvailability.workerUserId,u.id)).orderBy(desc(workerAvailability.availableDate)).limit(30);
    return c.json({data:{profile:profile??null,serviceAreas:areas,availability}});
  })
  .put('/me/profile', async c => {
    const u=c.get('authUser') as AuthUser; if(u.role!=='worker') return fail(c,'FORBIDDEN','Worker account required',403);
    const input=z.object({fullName:z.string().min(2).max(120).optional(),headline:z.string().max(140).optional(),bio:z.string().max(2000).optional(),skills:z.array(z.string().min(1).max(50)).max(30).optional(),languages:z.array(z.string().min(2).max(40)).max(12).optional(),city:z.string().min(2).max(80).optional(),serviceRadiusKm:z.number().int().min(1).max(100).optional(),hourlyRatePaise:z.number().int().min(5000).max(10000000).optional(),experienceYears:z.number().int().min(0).max(60).optional(),isAvailable:z.boolean().optional()}).safeParse(await c.req.json().catch(()=>null));
    if(!input.success)return fail(c,'VALIDATION_ERROR','Check worker profile details');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    const [row]=await db.insert(workerProfiles).values({userId:u.id,...input.data}).onConflictDoUpdate({target:workerProfiles.userId,set:{...input.data,updatedAt:new Date()}}).returning();
    if(input.data.fullName)await db.update(users).set({fullName:input.data.fullName}).where(eq(users.id,u.id));
    return c.json({data:row});
  })
  .put('/me/service-areas',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    const p=z.object({areas:z.array(z.object({areaName:z.string().min(2).max(120),city:z.string().min(2).max(80).default('Bengaluru'),latitude:z.number().min(-90).max(90).optional(),longitude:z.number().min(-180).max(180).optional()})).max(20)}).safeParse(await c.req.json().catch(()=>null));
    if(!p.success)return fail(c,'VALIDATION_ERROR','Invalid service areas');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;await db.delete(workerServiceAreas).where(eq(workerServiceAreas.workerUserId,u.id));if(p.data.areas.length)await db.insert(workerServiceAreas).values(p.data.areas.map(a=>({...a,workerUserId:u.id})));return c.json({data:{saved:p.data.areas.length}});
  })
  .put('/me/availability',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    const p=z.object({slots:z.array(z.object({availableDate:z.string().date(),startTime:z.string().regex(/^\d{2}:\d{2}$/),endTime:z.string().regex(/^\d{2}:\d{2}$/),isAvailable:z.boolean().default(true)})).max(60)}).safeParse(await c.req.json().catch(()=>null));
    if(!p.success)return fail(c,'VALIDATION_ERROR','Invalid availability slots');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;await db.delete(workerAvailability).where(eq(workerAvailability.workerUserId,u.id));if(p.data.slots.length)await db.insert(workerAvailability).values(p.data.slots.map(s=>({...s,workerUserId:u.id})));return c.json({data:{saved:p.data.slots.length}});
  })

  // A worker must accept the exact agreement version before applying.
  .post('/jobs/:id/agreement',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    const p=z.object({accepted:z.literal(true),agreementVersion:z.string().min(1).max(32)}).safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','Explicit agreement acceptance is required');if(p.data.agreementVersion!==AGREEMENT_VERSION)return fail(c,'AGREEMENT_VERSION_STALE','Please review and accept the latest worker agreement',409);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    const [job]=await db.select({id:jobs.id,status:jobs.status}).from(jobs).where(eq(jobs.id,c.req.param('id'))).limit(1);if(!job||job.status!=='published')return fail(c,'JOB_UNAVAILABLE','Job is not available',404);
    const [row]=await db.insert(jobAgreementAcceptances).values({jobId:job.id,workerUserId:u.id,agreementVersion:p.data.agreementVersion}).onConflictDoUpdate({target:[jobAgreementAcceptances.jobId,jobAgreementAcceptances.workerUserId],set:{agreementVersion:p.data.agreementVersion,acceptedAt:new Date()}}).returning();
    return c.json({data:row},201);
  })

  // Business dashboard and detailed applicant profiles.
  .get('/business/work-records',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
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
  })
  .get('/business/dashboard',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    const [biz]=await db.select().from(businesses).where(eq(businesses.ownerUserId,u.id)).limit(1);if(!biz)return c.json({data:{business:null,activeJobs:0,applicantsPending:0,confirmedWorkers:0,completedJobs:0}});
    const rows=await db.execute(sql`SELECT
      COUNT(DISTINCT j.id) FILTER (WHERE j.status IN ('published','filled','in_progress'))::int AS active_jobs,
      COUNT(DISTINCT a.id) FILTER (WHERE a.status IN ('pending','shortlisted'))::int AS applicants_pending,
      COUNT(DISTINCT sa.id) FILTER (WHERE sa.status IN ('assigned','confirmed','in_progress'))::int AS confirmed_workers,
      COUNT(DISTINCT j.id) FILTER (WHERE j.status='completed')::int AS completed_jobs
      FROM jobs j LEFT JOIN applications a ON a.job_id=j.id LEFT JOIN shift_assignments sa ON sa.job_id=j.id WHERE j.business_id=${biz.id}`);
    return c.json({data:{business:biz,...(rows[0] as any)}});
  })
  .get('/business/jobs/:id/applicants',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    const [job]=await db.select({id:jobs.id,businessOwner:businesses.ownerUserId}).from(jobs).innerJoin(businesses,eq(jobs.businessId,businesses.id)).where(eq(jobs.id,c.req.param('id'))).limit(1);
    if(!job)return fail(c,'NOT_FOUND','Job not found',404);if(job.businessOwner!==u.id)return fail(c,'FORBIDDEN','You do not own this job',403);
    const rows=await db.select({application:applications,worker:users,profile:workerProfiles}).from(applications).innerJoin(users,eq(applications.workerUserId,users.id)).leftJoin(workerProfiles,eq(workerProfiles.userId,users.id)).where(eq(applications.jobId,job.id)).orderBy(desc(applications.createdAt));
    return c.json({data:rows.map(r=>({application:r.application,worker:{id:r.worker.id,fullName:r.worker.fullName},profile:r.profile}))});
  })

  // Worker shift list and business shift attendance view.
  .get('/me/assignments',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    const rows=await db.select({assignment:shiftAssignments,job:jobs,attendance:shiftAttendance}).from(shiftAssignments).innerJoin(jobs,eq(shiftAssignments.jobId,jobs.id)).leftJoin(shiftAttendance,eq(shiftAttendance.assignmentId,shiftAssignments.id)).where(eq(shiftAssignments.workerUserId,u.id)).orderBy(desc(jobs.startsAt));
    return c.json({data:rows});
  })
  .get('/business/jobs/:id/shifts',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    const [job]=await db.select({id:jobs.id,owner:businesses.ownerUserId}).from(jobs).innerJoin(businesses,eq(jobs.businessId,businesses.id)).where(eq(jobs.id,c.req.param('id'))).limit(1);
    if(!job)return fail(c,'NOT_FOUND','Job not found',404);if(job.owner!==u.id)return fail(c,'FORBIDDEN','You do not own this job',403);
    const rows=await db.select({assignment:shiftAssignments,worker:users,profile:workerProfiles,attendance:shiftAttendance}).from(shiftAssignments).innerJoin(users,eq(users.id,shiftAssignments.workerUserId)).leftJoin(workerProfiles,eq(workerProfiles.userId,users.id)).leftJoin(shiftAttendance,eq(shiftAttendance.assignmentId,shiftAssignments.id)).where(eq(shiftAssignments.jobId,job.id));
    return c.json({data:rows});
  })

  // R2 upload is scoped to the authenticated worker's assigned shift.
  .post('/assignments/:id/attendance-photo',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    if(!c.env.MEDIA_BUCKET)return fail(c,'MEDIA_NOT_CONFIGURED','Attendance photo storage is not configured',503);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    const [assignment]=await db.select().from(shiftAssignments).where(and(eq(shiftAssignments.id,c.req.param('id')),eq(shiftAssignments.workerUserId,u.id))).limit(1);
    if(!assignment)return fail(c,'NOT_FOUND','Assigned shift not found',404);
    const body=await c.req.parseBody();const file=body.file;
    if(!(file instanceof File))return fail(c,'VALIDATION_ERROR','Attach an image file');
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)return fail(c,'INVALID_FILE','Use JPG, PNG or WebP up to 5 MB');
    const key='attendance/'+u.id+'/'+assignment.id+'/'+crypto.randomUUID()+'.'+(file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg');
    await c.env.MEDIA_BUCKET.put(key,file.stream(),{httpMetadata:{contentType:file.type},customMetadata:{workerUserId:u.id,assignmentId:assignment.id}});
    return c.json({data:{photoKey:key}},201);
  })

  // Check-in decisions (missing geofence, shift window, GPS accuracy and
  // server-side PostGIS distance) all come from the shared pure helper so the
  // ordering and codes stay identical for check-in and check-out.
  .post('/assignments/:id/check-in',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    const p=point.safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','GPS, accuracy and uploaded arrival photo are required');
    if(!p.data.photoKey.startsWith('attendance/'+u.id+'/'+c.req.param('id')+'/'))return fail(c,'INVALID_EVIDENCE','Photo does not belong to this worker or assigned shift');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    const [row]=await db.execute(sql`SELECT sa.id AS assignment_id, j.id AS job_id, j.starts_at, j.ends_at, j.attendance_radius_meters,
      j.location IS NOT NULL AS location_present,
      ST_DWithin(j.location,ST_SetSRID(ST_MakePoint(${p.data.longitude},${p.data.latitude}),4326)::geography,j.attendance_radius_meters) AS inside
      FROM shift_assignments sa JOIN jobs j ON j.id=sa.job_id
      WHERE sa.id=${c.req.param('id')} AND sa.worker_user_id=${u.id} AND sa.status IN ('assigned','confirmed') LIMIT 1`) as any[];
    if(!row)return fail(c,'NOT_FOUND','Active shift assignment not found',404);
    const decision=attendanceDecision({locationPresent:!!row.location_present,inside:!!row.inside,accuracyM:p.data.accuracyM,nowMs:Date.now(),startsAtMs:new Date(row.starts_at).getTime(),endsAtMs:new Date(row.ends_at).getTime()});
    if(!decision.ok)return fail(c,decision.code,decision.message,attendanceStatusFor(decision.code));
    const [attendance]=await db.insert(shiftAttendance).values({assignmentId:row.assignment_id,checkInAt:new Date(),checkInLat:p.data.latitude,checkInLng:p.data.longitude,checkInAccuracyM:p.data.accuracyM,checkInPhotoKey:p.data.photoKey}).onConflictDoNothing().returning();
    if(!attendance)return fail(c,'ALREADY_CHECKED_IN','Check-in already exists',409);
    await db.update(shiftAssignments).set({status:'in_progress'}).where(eq(shiftAssignments.id,row.assignment_id));await db.update(jobs).set({status:'in_progress'}).where(eq(jobs.id,row.job_id));
    await db.insert(auditLogs).values({actorUserId:u.id,action:'attendance.check_in',entityType:'shift_assignment',entityId:row.assignment_id,metadata:{accuracyM:p.data.accuracyM}});
    // Notify business owner that worker has checked in (fire-and-forget).
    void (async()=>{try{const bizRows=await db.select({token:pushTokens.token}).from(pushTokens).innerJoin(shiftAssignments,eq(shiftAssignments.id,row.assignment_id)).innerJoin(jobs,eq(jobs.id,shiftAssignments.jobId)).innerJoin(businesses,eq(businesses.id,jobs.businessId)).where(eq(pushTokens.userId,businesses.ownerUserId));if(bizRows.length)await sendPushNotification(bizRows.map(r=>r.token),'Worker checked in','A worker has arrived at the venue.',{assignmentId:row.assignment_id},c.env.EXPO_ACCESS_TOKEN);}catch{}})();
    return c.json({data:attendance},201);
  })
  .post('/assignments/:id/check-out',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    const p=point.safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','GPS, accuracy and departure photo are required');
    if(!p.data.photoKey.startsWith('attendance/'+u.id+'/'+c.req.param('id')+'/'))return fail(c,'INVALID_EVIDENCE','Photo does not belong to this worker or assigned shift');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    const [row]=await db.select({attendance:shiftAttendance,assignment:shiftAssignments}).from(shiftAttendance).innerJoin(shiftAssignments,eq(shiftAttendance.assignmentId,shiftAssignments.id)).where(and(eq(shiftAssignments.id,c.req.param('id')),eq(shiftAssignments.workerUserId,u.id))).limit(1);
    if(!row||!row.attendance.checkInAt)return fail(c,'CHECK_IN_REQUIRED','Check in before checking out',409);
    if(row.attendance.checkOutAt)return fail(c,'ALREADY_CHECKED_OUT','Check-out already recorded',409);
    const geo=await db.execute(sql`SELECT j.location IS NOT NULL AS location_present, ST_DWithin(j.location,ST_SetSRID(ST_MakePoint(${p.data.longitude},${p.data.latitude}),4326)::geography,j.attendance_radius_meters) AS inside FROM shift_assignments sa JOIN jobs j ON j.id=sa.job_id WHERE sa.id=${c.req.param('id')} LIMIT 1`);
    const decision=attendanceDecision({locationPresent:!!(geo[0] as any)?.location_present,inside:!!(geo[0] as any)?.inside,accuracyM:p.data.accuracyM,nowMs:Date.now(),startsAtMs:Number.NEGATIVE_INFINITY,endsAtMs:Number.POSITIVE_INFINITY},{OUTSIDE_GEOFENCE:'Check-out must be recorded at the assigned venue',JOB_GEOFENCE_UNAVAILABLE:'This job has no venue location configured. Ask the business to update the job before checking out'});
    if(!decision.ok)return fail(c,decision.code,decision.message,attendanceStatusFor(decision.code));
    const [updated]=await db.update(shiftAttendance).set({checkOutAt:new Date(),checkOutLat:p.data.latitude,checkOutLng:p.data.longitude,checkOutAccuracyM:p.data.accuracyM,checkOutPhotoKey:p.data.photoKey,updatedAt:new Date()}).where(eq(shiftAttendance.id,row.attendance.id)).returning();
    await db.update(shiftAssignments).set({status:'completed'}).where(eq(shiftAssignments.id,c.req.param('id')));
    await db.insert(auditLogs).values({actorUserId:u.id,action:'attendance.check_out',entityType:'shift_assignment',entityId:c.req.param('id'),metadata:{accuracyM:p.data.accuracyM}});
    // Notify business owner that worker has checked out (fire-and-forget).
    void (async()=>{try{const bizRows=await db.select({token:pushTokens.token}).from(pushTokens).innerJoin(shiftAssignments,eq(shiftAssignments.id,c.req.param('id'))).innerJoin(jobs,eq(jobs.id,shiftAssignments.jobId)).innerJoin(businesses,eq(businesses.id,jobs.businessId)).where(eq(pushTokens.userId,businesses.ownerUserId));if(bizRows.length)await sendPushNotification(bizRows.map(r=>r.token),'Worker checked out','A worker has completed their shift. Please approve attendance.',{assignmentId:c.req.param('id')},c.env.EXPO_ACCESS_TOKEN);}catch{}})();
    return c.json({data:updated});
  })
  .post('/business/assignments/:id/approve-attendance',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    const p=z.object({approvedMinutes:z.number().int().min(1).max(24*60).optional(),exceptionReason:z.string().max(1000).optional()}).safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','Approved minutes must be between 1 and 1440');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    const [row]=await db.select({attendance:shiftAttendance,job:jobs,owner:businesses.ownerUserId}).from(shiftAttendance).innerJoin(shiftAssignments,eq(shiftAttendance.assignmentId,shiftAssignments.id)).innerJoin(jobs,eq(shiftAssignments.jobId,jobs.id)).innerJoin(businesses,eq(jobs.businessId,businesses.id)).where(eq(shiftAssignments.id,c.req.param('id'))).limit(1);
    if(!row)return fail(c,'NOT_FOUND','Attendance not found',404);if(row.owner!==u.id)return fail(c,'FORBIDDEN','You do not own this shift',403);
    if(!row.attendance.checkInAt||!row.attendance.checkOutAt)return fail(c,'ATTENDANCE_INCOMPLETE','Worker must check in and out first',409);
    // Verified hours default to the server-recorded check-in/check-out span,
    // never to client-supplied arithmetic.
    const approvedMinutes=p.data.approvedMinutes??Math.min(24*60,Math.max(1,Math.round((row.attendance.checkOutAt.getTime()-row.attendance.checkInAt.getTime())/60000)));
    const [updated]=await db.update(shiftAttendance).set({approvedAt:new Date(),approvedBy:u.id,approvedMinutes,exceptionReason:p.data.exceptionReason??null,updatedAt:new Date()}).where(eq(shiftAttendance.id,row.attendance.id)).returning();
    await db.insert(auditLogs).values({actorUserId:u.id,action:'attendance.approve',entityType:'shift_assignment',entityId:c.req.param('id'),metadata:{approvedMinutes}});
    // Notify worker that their attendance has been approved (fire-and-forget).
    void (async()=>{try{const [asgn]=await db.select({workerUserId:shiftAssignments.workerUserId}).from(shiftAssignments).where(eq(shiftAssignments.id,c.req.param('id'))).limit(1);if(asgn){const ptRows=await db.select({token:pushTokens.token}).from(pushTokens).where(eq(pushTokens.userId,asgn.workerUserId));if(ptRows.length)await sendPushNotification(ptRows.map(r=>r.token),'Attendance approved','Your shift attendance has been approved.',{assignmentId:c.req.param('id'),approvedMinutes},c.env.EXPO_ACCESS_TOKEN);}}catch{}})();
    return c.json({data:updated});
  })
  // Authenticated streaming preview of a worker's attendance evidence photo;
  // the R2 key never leaves the API and no presigned URL is minted.
  .get('/business/assignments/:id/evidence/:kind',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    const kind=c.req.param('kind');if(kind!=='arrival'&&kind!=='departure')return fail(c,'VALIDATION_ERROR','Evidence kind must be arrival or departure');
    if(!c.env.MEDIA_BUCKET)return fail(c,'MEDIA_NOT_CONFIGURED','Attendance photo storage is not configured',503);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    const [row]=await db.select({attendance:shiftAttendance,owner:businesses.ownerUserId}).from(shiftAttendance).innerJoin(shiftAssignments,eq(shiftAttendance.assignmentId,shiftAssignments.id)).innerJoin(jobs,eq(shiftAssignments.jobId,jobs.id)).innerJoin(businesses,eq(jobs.businessId,businesses.id)).where(eq(shiftAssignments.id,c.req.param('id'))).limit(1);
    if(!row)return fail(c,'NOT_FOUND','Attendance not found',404);if(row.owner!==u.id)return fail(c,'FORBIDDEN','You do not own this shift',403);
    const key=kind==='arrival'?row.attendance.checkInPhotoKey:row.attendance.checkOutPhotoKey;
    if(!key)return c.json({error:{code:'EVIDENCE_NOT_FOUND',message:'No '+(kind==='arrival'?'arrival':'departure')+' photo was uploaded for this shift'}},404);
    const object=await c.env.MEDIA_BUCKET.get(key);
    if(!object)return c.json({error:{code:'EVIDENCE_NOT_FOUND',message:'The stored attendance photo is no longer available'}},404);
    return c.body(object.body,200,{'content-type':object.httpMetadata?.contentType??'image/jpeg','cache-control':'private, no-store'});
  })

  // Only a business owner may review a worker after the assigned shift is completed.
  .post('/business/assignments/:id/review',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    const p=z.object({rating:z.number().int().min(1).max(5),tags:z.array(z.string().max(40)).max(10).default([]),comment:z.string().max(1000).optional()}).safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','Rating must be between 1 and 5');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    const [row]=await db.select({assignment:shiftAssignments,owner:businesses.ownerUserId,attendance:shiftAttendance}).from(shiftAssignments).innerJoin(jobs,eq(shiftAssignments.jobId,jobs.id)).innerJoin(businesses,eq(jobs.businessId,businesses.id)).leftJoin(shiftAttendance,eq(shiftAttendance.assignmentId,shiftAssignments.id)).where(eq(shiftAssignments.id,c.req.param('id'))).limit(1);
    if(!row)return fail(c,'NOT_FOUND','Shift not found',404);if(row.owner!==u.id)return fail(c,'FORBIDDEN','You do not own this shift',403);
    if(row.assignment.status!=='completed'||!row.attendance?.approvedAt)return fail(c,'SHIFT_NOT_APPROVED','Approve attendance before reviewing',409);
    const [review]=await db.insert(workerReviews).values({assignmentId:row.assignment.id,reviewerUserId:u.id,workerUserId:row.assignment.workerUserId,...p.data}).onConflictDoNothing().returning();
    if(!review)return fail(c,'ALREADY_REVIEWED','This shift has already been reviewed',409);
    await db.insert(auditLogs).values({actorUserId:u.id,action:'worker.review',entityType:'shift_assignment',entityId:row.assignment.id});
    return c.json({data:review},201);
  })
  .get('/me/work-history',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    const rows=await db.select({assignment:shiftAssignments,job:jobs,attendance:shiftAttendance,review:workerReviews})
      .from(shiftAssignments).innerJoin(jobs,eq(shiftAssignments.jobId,jobs.id))
      .leftJoin(shiftAttendance,eq(shiftAttendance.assignmentId,shiftAssignments.id))
      .leftJoin(workerReviews,eq(workerReviews.assignmentId,shiftAssignments.id))
      .where(and(eq(shiftAssignments.workerUserId,u.id),eq(shiftAssignments.status,'completed')))
      .orderBy(desc(jobs.startsAt)).limit(250);
    const approved=rows.filter(r=>r.attendance?.approvedAt);
    return c.json({data:{records:approved,totalCompleted:rows.length,verifiedCompleted:approved.length,totalApprovedMinutes:approved.reduce((n,r)=>n+(r.attendance?.approvedMinutes??0),0)}});
  })
  .get('/me/reviews',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='worker')return fail(c,'FORBIDDEN','Worker account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    const reviews=await db.select().from(workerReviews).where(eq(workerReviews.workerUserId,u.id)).orderBy(desc(workerReviews.createdAt));
    const completed=await db.select().from(shiftAssignments).where(and(eq(shiftAssignments.workerUserId,u.id),eq(shiftAssignments.status,'completed')));
    const avg=reviews.length?reviews.reduce((n,r)=>n+r.rating,0)/reviews.length:0;
    const count=completed.length;
    const tier=computeTier({completedShifts:count,averageRating:avg});
    return c.json({data:{averageRating:Number(avg.toFixed(2)),total:reviews.length,completedShifts:count,tier,reviews}});
  })

  // In-app notifications and user-submitted moderation cases.
  .get('/me/notifications',async c=>{
    const u=c.get('authUser') as AuthUser;if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;return c.json({data:await db.select().from(notifications).where(eq(notifications.userId,u.id)).orderBy(desc(notifications.createdAt)).limit(100)});
  })
  .patch('/me/notifications/:id/read',async c=>{
    const u=c.get('authUser') as AuthUser;if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;const [row]=await db.update(notifications).set({readAt:new Date()}).where(and(eq(notifications.id,c.req.param('id')),eq(notifications.userId,u.id))).returning();return row?c.json({data:row}):fail(c,'NOT_FOUND','Notification not found',404);
  })
  .post('/reports',async c=>{
    const u=c.get('authUser') as AuthUser;const p=z.object({subjectType:z.enum(['worker','business','job','attendance']),subjectId:z.string().uuid(),reason:z.string().min(3).max(80),description:z.string().max(2000).optional()}).safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','Provide a valid report');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;const [row]=await db.insert(moderationCases).values({reporterUserId:u.id,...p.data}).returning();return c.json({data:row},201);
  })
  .get('/admin/moderation',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='platform_admin')return fail(c,'FORBIDDEN','Platform admin required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;return c.json({data:await db.select().from(moderationCases).where(eq(moderationCases.status,'open')).orderBy(desc(moderationCases.createdAt)).limit(100)});
  })
  .patch('/admin/moderation/:id',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='platform_admin')return fail(c,'FORBIDDEN','Platform admin required',403);
    const p=z.object({status:z.enum(['under_review','resolved','dismissed']),resolution:z.string().max(2000).optional()}).safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','Invalid moderation decision');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;const [row]=await db.update(moderationCases).set({...p.data,reviewedBy:u.id,updatedAt:new Date()}).where(eq(moderationCases.id,c.req.param('id'))).returning();if(!row)return fail(c,'NOT_FOUND','Case not found',404);await db.insert(auditLogs).values({actorUserId:u.id,action:'moderation.update',entityType:'moderation_case',entityId:row.id,metadata:p.data});return c.json({data:row});
  })
  .get('/business/profile',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;const [row]=await db.select().from(businesses).where(eq(businesses.ownerUserId,u.id)).limit(1);return c.json({data:row??null});
  })
  .put('/business/profile',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    const p=z.object({name:z.string().min(2).max(160),description:z.string().max(3000).optional(),city:z.string().min(2).max(80).default('Bengaluru'),phone:z.preprocess(v=>v===''?undefined:v,z.string().regex(/^\+?[1-9]\d{7,14}$/).optional()),email:z.preprocess(v=>v===''?undefined:v,z.string().email().max(254).optional()),address:z.string().max(1000).optional(),category:z.string().max(80).optional(),website:z.preprocess(v=>v===''?undefined:v,z.string().url().max(255).optional())}).safeParse(await c.req.json().catch(()=>null));
    if(!p.success)return fail(c,'VALIDATION_ERROR','Check business profile details');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;const [existing]=await db.select().from(businesses).where(eq(businesses.ownerUserId,u.id)).limit(1);const [row]=existing?await db.update(businesses).set({...p.data,updatedAt:new Date()}).where(eq(businesses.id,existing.id)).returning():await db.insert(businesses).values({ownerUserId:u.id,...p.data}).returning();return c.json({data:row});
  })
  .patch('/business/jobs/:id',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    const p=z.object({status:z.enum(['draft','published','cancelled']),title:z.string().min(3).max(160).optional(),description:z.string().min(20).max(5000).optional(),reportingInstructions:z.string().max(2000).optional(),dressCode:z.string().max(500).optional(),mealsProvided:z.boolean().optional(),transportProvided:z.boolean().optional(),city:z.string().min(2).max(80).optional(),locationText:z.string().min(3).max(240).optional(),latitude:optionalCoordinate(-90,90),longitude:optionalCoordinate(-180,180)})
      .refine(v=>(v.latitude===undefined)===(v.longitude===undefined),{path:['latitude'],message:'Provide both latitude and longitude'})
      .safeParse(await c.req.json().catch(()=>null));
    if(!p.success)return fail(c,'VALIDATION_ERROR','Invalid job update');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const{db,client}=getDb(database(c)!);
    const [row]=await db.select({job:jobs,owner:businesses.ownerUserId}).from(jobs).innerJoin(businesses,eq(jobs.businessId,businesses.id)).where(eq(jobs.id,c.req.param('id'))).limit(1);if(!row)return fail(c,'NOT_FOUND','Job not found',404);if(row.owner!==u.id)return fail(c,'FORBIDDEN','You do not own this job',403);if(row.job.status==='completed'||row.job.status==='filled'&&p.data.status==='draft')return fail(c,'INVALID_TRANSITION','This job cannot be moved to that status',409);
    // Venue repairs run in one transaction: the geography update must verify,
    // otherwise the transaction throws and nothing (job fields included) is
    // persisted.
    let updated:{error?:string;row:any};
    try{
      updated=await client.begin(async tx=>{
        const[next]=await tx`UPDATE jobs SET title=COALESCE(${p.data.title??null},title),description=COALESCE(${p.data.description??null},description),reporting_instructions=COALESCE(${p.data.reportingInstructions??null},reporting_instructions),dress_code=COALESCE(${p.data.dressCode??null},dress_code),meals_provided=COALESCE(${p.data.mealsProvided??null},meals_provided),transport_provided=COALESCE(${p.data.transportProvided??null},transport_provided),city=COALESCE(${p.data.city??null},city),location_text=COALESCE(${p.data.locationText??null},location_text),latitude=COALESCE(${p.data.latitude??null},latitude),longitude=COALESCE(${p.data.longitude??null},longitude),status=COALESCE(${p.data.status??null},status) WHERE id=${row.job.id} RETURNING *`;
        if(p.data.latitude!==undefined&&p.data.longitude!==undefined){
          await tx`UPDATE jobs SET location=ST_SetSRID(ST_MakePoint(${p.data.longitude},${p.data.latitude}),4326)::geography WHERE id=${row.job.id}`;
          const verified=await tx`SELECT location IS NOT NULL AS ok FROM jobs WHERE id=${row.job.id}`;
          if(!verified[0]?.ok)throw new Error('JOB_GEOFENCE_UNAVAILABLE');
        }
        return {error:undefined as string|undefined,row:next};
      });
    }catch(error){
      if(error instanceof Error&&error.message==='JOB_GEOFENCE_UNAVAILABLE')return fail(c,'JOB_GEOFENCE_UNAVAILABLE','The venue location could not be saved; the job update was rolled back',409);
      throw error;
    }
    if(p.data.status==='cancelled'){const assigned=await db.select({workerUserId:shiftAssignments.workerUserId}).from(shiftAssignments).where(eq(shiftAssignments.jobId,row.job.id));await db.update(shiftAssignments).set({status:'cancelled'}).where(and(eq(shiftAssignments.jobId,row.job.id),eq(shiftAssignments.status,'assigned')));if(assigned.length){await db.insert(notifications).values(assigned.map(a=>({userId:a.workerUserId,type:'job.cancelled',title:'Shift cancelled',body:'A business has cancelled a shift you were assigned to.',data:{jobId:row.job.id}})));// Fire-and-forget push delivery
const ptRows=await db.select({token:pushTokens.token,userId:pushTokens.userId}).from(pushTokens).where(sql`${pushTokens.userId} = ANY(${assigned.map(a=>a.workerUserId)}::uuid[])`);if(ptRows.length){void sendPushNotification(ptRows.map(r=>r.token),'Shift cancelled','A business has cancelled a shift you were assigned to.',{jobId:row.job.id},c.env.EXPO_ACCESS_TOKEN);}}}
    await db.insert(auditLogs).values({actorUserId:u.id,action:'job.update',entityType:'job',entityId:row.job.id,metadata:p.data});return c.json({data:updated.row});
  })
  .post('/business/jobs/:id/complete',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='business')return fail(c,'FORBIDDEN','Business account required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    const [job]=await db.select({job:jobs,owner:businesses.ownerUserId}).from(jobs).innerJoin(businesses,eq(jobs.businessId,businesses.id)).where(eq(jobs.id,c.req.param('id'))).limit(1);
    if(!job)return fail(c,'NOT_FOUND','Job not found',404);if(job.owner!==u.id)return fail(c,'FORBIDDEN','You do not own this job',403);
    const totals=await db.execute(sql`SELECT COUNT(sa.id)::int AS total, COUNT(sa.id) FILTER (WHERE sa.status='completed')::int AS completed, COUNT(sa.id) FILTER (WHERE sa.status='completed' AND att.approved_at IS NOT NULL)::int AS approved FROM shift_assignments sa LEFT JOIN shift_attendance att ON att.assignment_id=sa.id WHERE sa.job_id=${job.job.id}`);
    const t=totals[0] as any;if(Number(t?.total??0)===0||Number(t?.total)!==Number(t?.completed)||Number(t?.total)!==Number(t?.approved))return fail(c,'SHIFTS_NOT_APPROVED','Every assigned worker must complete the shift and have attendance approved',409);
    const [updated]=await db.update(jobs).set({status:'completed'}).where(eq(jobs.id,job.job.id)).returning();
    await db.insert(auditLogs).values({actorUserId:u.id,action:'job.complete',entityType:'job',entityId:job.job.id});
    return c.json({data:updated});
  })
  .get('/admin/overview',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='platform_admin')return fail(c,'FORBIDDEN','Platform admin required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;const rows=await db.execute(sql`SELECT (SELECT COUNT(*)::int FROM users WHERE role='worker') AS workers,(SELECT COUNT(*)::int FROM users WHERE role='business') AS businesses,(SELECT COUNT(*)::int FROM jobs) AS jobs,(SELECT COUNT(*)::int FROM jobs WHERE status='published') AS published_jobs,(SELECT COUNT(*)::int FROM moderation_cases WHERE status='open') AS open_reports,(SELECT COUNT(*)::int FROM businesses WHERE verification_status='pending') AS pending_business_verification,(SELECT COUNT(*)::int FROM worker_profiles WHERE verification_status='pending') AS pending_worker_verification`);return c.json({data:rows[0]});
  })
  .get('/admin/businesses',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='platform_admin')return fail(c,'FORBIDDEN','Platform admin required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;return c.json({data:await db.select().from(businesses).orderBy(desc(businesses.createdAt)).limit(200)});
  })
  .patch('/admin/businesses/:id/verification',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='platform_admin')return fail(c,'FORBIDDEN','Platform admin required',403);
    const p=z.object({status:z.enum(['pending','verified','rejected']),notes:z.string().max(2000).optional()}).safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','Invalid verification decision');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;const [row]=await db.update(businesses).set({verificationStatus:p.data.status,verificationNotes:p.data.notes??null,updatedAt:new Date()}).where(eq(businesses.id,c.req.param('id'))).returning();if(!row)return fail(c,'NOT_FOUND','Business not found',404);await db.insert(auditLogs).values({actorUserId:u.id,action:'business.verify',entityType:'business',entityId:row.id,metadata:{status:p.data.status}});return c.json({data:row});
  })
  .get('/admin/workers',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='platform_admin')return fail(c,'FORBIDDEN','Platform admin required',403);
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;return c.json({data:await db.select({user:users,profile:workerProfiles}).from(users).leftJoin(workerProfiles,eq(workerProfiles.userId,users.id)).where(eq(users.role,'worker')).orderBy(desc(users.createdAt)).limit(200)});
  })
  .patch('/admin/workers/:id/verification',async c=>{
    const u=c.get('authUser') as AuthUser;if(u.role!=='platform_admin')return fail(c,'FORBIDDEN','Platform admin required',403);
    const p=z.object({status:z.enum(['pending','verified','rejected'])}).safeParse(await c.req.json().catch(()=>null));if(!p.success)return fail(c,'VALIDATION_ERROR','Invalid verification decision');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;const [row]=await db.update(workerProfiles).set({verificationStatus:p.data.status,updatedAt:new Date()}).where(eq(workerProfiles.userId,c.req.param('id'))).returning();if(!row)return fail(c,'NOT_FOUND','Worker profile not found',404);await db.insert(auditLogs).values({actorUserId:u.id,action:'worker.verify',entityType:'worker',entityId:row.userId,metadata:{status:p.data.status}});return c.json({data:row});
  })
  // Push token registration and deregistration.
  .post('/me/push-token',async c=>{
    const u=c.get('authUser') as AuthUser;
    const p=z.object({platform:z.enum(['android','ios']),token:z.string().min(1).max(512)}).safeParse(await c.req.json().catch(()=>null));
    if(!p.success)return fail(c,'VALIDATION_ERROR','Provide platform and token');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    await db.insert(pushTokens).values({userId:u.id,platform:p.data.platform,token:p.data.token}).onConflictDoUpdate({target:[pushTokens.userId,pushTokens.token],set:{updatedAt:new Date()}});
    return c.json({data:{ok:true}});
  })
  .delete('/me/push-token',async c=>{
    const u=c.get('authUser') as AuthUser;
    const p=z.object({token:z.string().min(1).max(512)}).safeParse(await c.req.json().catch(()=>null));
    if(!p.success)return fail(c,'VALIDATION_ERROR','Provide token');
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    await db.delete(pushTokens).where(and(eq(pushTokens.userId,u.id),eq(pushTokens.token,p.data.token)));
    return c.json({data:{ok:true}});
  })
  // Account deletion (soft-delete).
  .delete('/me/account',async c=>{
    const u=c.get('authUser') as AuthUser;
    if(!database(c))return fail(c,'DATABASE_NOT_CONFIGURED','Database is not configured',503);
    const db=getDb(database(c)!).db;
    // Soft-delete user: anonymise phone, clear name, deactivate
    const deletedPhone='deleted_'+u.id.replace(/-/g,'').slice(0,8);
    await db.update(users).set({isActive:false,phone:deletedPhone,fullName:null}).where(eq(users.id,u.id));
    // Remove worker data
    await db.delete(workerProfiles).where(eq(workerProfiles.userId,u.id));
    await db.delete(workerServiceAreas).where(eq(workerServiceAreas.workerUserId,u.id));
    await db.delete(workerAvailability).where(eq(workerAvailability.workerUserId,u.id));
    await db.delete(jobAgreementAcceptances).where(eq(jobAgreementAcceptances.workerUserId,u.id));
    await db.delete(pushTokens).where(eq(pushTokens.userId,u.id));
    // Suspend business if business role
    if(u.role==='business'){
      await db.update(businesses).set({verificationStatus:'suspended'}).where(eq(businesses.ownerUserId,u.id));
    }
    await db.insert(auditLogs).values({actorUserId:u.id,action:'account.deleted',entityType:'user',entityId:u.id,metadata:{}});
    return c.json({data:{message:'Account deleted'}});
  });
