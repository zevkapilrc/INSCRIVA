import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { assignOfficerSchema } from '@/lib/validation';
import { recordAuditLog } from '@/lib/audit';
import { AppError, getClientIp, jsonError } from '@/lib/utils';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    verifySameOrigin(request);
    const ctx = await requireInstitutionContext('applications:assign');
    const { id } = await params;
    const body = assignOfficerSchema.parse(await request.json());

    const [app, membership] = await Promise.all([
      prisma.application.findFirst({
        where: { id, institutionId: ctx.institutionId, deletedAt: null },
        select: { id: true, applicationNumber: true },
      }),
      prisma.institutionMembership.findFirst({
        where: { institutionId: ctx.institutionId, userId: body.officerId, status: 'ACTIVE' },
        include: { user: { select: { id: true, fullName: true, email: true } } },
      }),
    ]);

    if (!app) throw new AppError('Application not found.', 404, 'NOT_FOUND');
    if (!membership) throw new AppError('Officer does not belong to this institution.', 400, 'INVALID_OFFICER');

    const assignment = await prisma.$transaction(async (tx) => {
      await tx.applicationAssignment.updateMany({
        where: { applicationId: app.id, unassignedAt: null },
        data: { unassignedAt: new Date() },
      });

      const created = await tx.applicationAssignment.create({
        data: {
          institutionId: ctx.institutionId,
          applicationId: app.id,
          officerId: body.officerId,
          assignedById: ctx.userId,
          notes: body.notes || null,
        },
        include: { officer: { select: { id: true, fullName: true, email: true } } },
      });

      await tx.notification.create({
        data: {
          institutionId: ctx.institutionId,
          userId: body.officerId,
          eventType: 'OFFICER_ASSIGNED',
          channel: 'IN_APP',
          title: `Assigned application ${app.applicationNumber}`,
          message: body.notes || `You have been assigned to review ${app.applicationNumber}.`,
          metadata: { applicationId: app.id },
        },
      });

      return created;
    });

    await recordAuditLog({
      institutionId: ctx.institutionId,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: 'APPLICATION_ASSIGNED',
      targetType: 'Application',
      targetId: app.id,
      metadata: { officerId: body.officerId, officerEmail: membership.user.email },
      ipAddress: getClientIp(request),
    });

    return Response.json({ assignment }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
