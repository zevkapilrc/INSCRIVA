import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { validateTransition } from '@/lib/workflow';
import { recordAuditLog } from '@/lib/audit';
import { getClientIp, jsonError } from '@/lib/utils';
import { isDevModeActive, getDevStore, addDevAudit } from '@/lib/dev-store';

const bulkSchema = z.object({
  applicationIds: z.array(z.string().min(1)).min(1).max(200),
  action: z.enum(['TRANSITION', 'ASSIGN']),
  toStatus: z
    .enum([
      'INITIAL_SCREENING',
      'DOCUMENT_VERIFICATION',
      'UNDER_REVIEW',
      'APPROVED',
      'REJECTED',
      'WAITLISTED',
      'ENROLLMENT_CONFIRMED',
      'WITHDRAWN',
    ])
    .optional(),
  reason: z.string().trim().max(1000).optional(),
  officerId: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const ctx = await requireInstitutionContext('applications:transition');
    const body = bulkSchema.parse(await request.json());

    if (isDevModeActive()) {
      const store = getDevStore();
      const succeeded: string[] = [];
      const failed: Array<{ id: string; error: string }> = [];
      if (body.action === 'TRANSITION' && body.toStatus) {
        for (const id of body.applicationIds) {
          const app = store.applications.find((a) => a.id === id);
          if (!app) continue;
          const check = validateTransition(app.status, body.toStatus, ctx.role, body.reason);
          if (!check.allowed) {
            failed.push({ id, error: check.error || 'Denied' });
            continue;
          }
          app.status = body.toStatus;
          succeeded.push(id);
        }
      }
      addDevAudit(`BULK_${body.action}`, 'Application', null, ctx.email);
      return Response.json({ succeeded, failed });
    }

    const apps = await prisma.application.findMany({
      where: {
        id: { in: body.applicationIds },
        institutionId: ctx.institutionId,
        deletedAt: null,
      },
      select: { id: true, status: true, applicationNumber: true },
    });

    const succeeded: string[] = [];
    const failed: Array<{ id: string; error: string }> = [];

    if (body.action === 'TRANSITION' && body.toStatus) {
      for (const app of apps) {
        const check = validateTransition(app.status, body.toStatus, ctx.role, body.reason);
        if (!check.allowed) {
          failed.push({ id: app.id, error: check.error || 'Denied' });
          continue;
        }
        await prisma.$transaction([
          prisma.application.update({
            where: { id: app.id },
            data: { status: body.toStatus, ...(body.toStatus === 'REJECTED' && { rejectionReason: body.reason || null }) },
          }),
          prisma.applicationStatusHistory.create({
            data: {
              institutionId: ctx.institutionId,
              applicationId: app.id,
              fromStatus: app.status,
              toStatus: body.toStatus,
              actorId: ctx.userId,
              reason: body.reason || 'Bulk status update',
            },
          }),
        ]);
        succeeded.push(app.id);
      }
    } else if (body.action === 'ASSIGN' && body.officerId) {
      for (const app of apps) {
        await prisma.applicationAssignment.create({
          data: {
            institutionId: ctx.institutionId,
            applicationId: app.id,
            officerId: body.officerId,
            assignedById: ctx.userId,
            notes: 'Bulk assignment',
          },
        });
        succeeded.push(app.id);
      }
    }

    await recordAuditLog({
      institutionId: ctx.institutionId,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: `BULK_${body.action}`,
      targetType: 'Application',
      metadata: { succeeded: succeeded.length, failed: failed.length, toStatus: body.toStatus },
      ipAddress: getClientIp(request),
    });

    return Response.json({ succeeded, failed });
  } catch (err) {
    return jsonError(err);
  }
}
