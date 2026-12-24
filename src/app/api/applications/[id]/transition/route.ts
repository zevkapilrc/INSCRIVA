import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { transitionSchema } from '@/lib/validation';
import { validateTransition, STATUS_LABELS } from '@/lib/workflow';
import { recordAuditLog } from '@/lib/audit';
import { sendEmail } from '@/lib/email';
import { AppError, getClientIp, jsonError } from '@/lib/utils';
import { isDevModeActive, getDevStore, addDevAudit } from '@/lib/dev-store';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    verifySameOrigin(request);
    const ctx = await requireInstitutionContext('applications:read');
    const { id } = await params;
    const body = transitionSchema.parse(await request.json());

    if (isDevModeActive()) {
      const store = getDevStore();
      const app = store.applications.find((a) => a.id === id);
      if (!app) throw new AppError('Application not found.', 404, 'NOT_FOUND');
      const check = validateTransition(app.status, body.toStatus, ctx.role, body.reason);
      if (!check.allowed) throw new AppError(check.error || 'Transition denied.', 403, 'TRANSITION_DENIED');
      if (check.allocatesSeat) {
        const course = store.courses.find((c) => c.id === app.courseId);
        if (course && course.allocatedSeats >= course.sanctionedSeats) {
          throw new AppError('No seats remaining in this course.', 409, 'SEAT_CAPACITY_EXCEEDED');
        }
        if (course) course.allocatedSeats += 1;
      }
      if (check.releasesSeat) {
        const course = store.courses.find((c) => c.id === app.courseId);
        if (course && course.allocatedSeats > 0) course.allocatedSeats -= 1;
      }
      const prev = app.status;
      app.status = body.toStatus;
      if (body.toStatus === 'REJECTED') app.rejectionReason = body.reason || null;
      app.statusHistory.unshift({
        id: `h-${Date.now()}`,
        fromStatus: prev,
        toStatus: body.toStatus,
        reason: body.reason || null,
        createdAt: new Date().toISOString(),
        actor: { id: ctx.userId, fullName: ctx.fullName, email: ctx.email },
      });
      addDevAudit('APPLICATION_STATUS_CHANGED', 'Application', app.id, ctx.email);
      return Response.json({ application: app, emailStatus: 'SKIPPED' });
    }

    const app = await prisma.application.findFirst({
      where: { id, institutionId: ctx.institutionId, deletedAt: null },
      include: {
        student: { select: { id: true, fullName: true, email: true } },
        course: { select: { id: true, name: true, sanctionedSeats: true, allocatedSeats: true } },
      },
    });
    if (!app) throw new AppError('Application not found.', 404, 'NOT_FOUND');

    const check = validateTransition(app.status, body.toStatus, ctx.role, body.reason);
    if (!check.allowed) {
      throw new AppError(check.error || 'Transition denied.', 403, 'TRANSITION_DENIED');
    }

    const updated = await prisma.$transaction(async (tx) => {
      // Seat allocation safety inside transaction — never over-allocate
      if (check.allocatesSeat) {
        const course = await tx.course.findUnique({ where: { id: app.courseId } });
        if (!course || course.allocatedSeats >= course.sanctionedSeats) {
          throw new AppError(
            `No seats remaining in ${app.course.name} (${course?.allocatedSeats ?? 0}/${course?.sanctionedSeats ?? 0}).`,
            409,
            'SEAT_CAPACITY_EXCEEDED',
          );
        }
        await tx.course.update({
          where: { id: app.courseId },
          data: { allocatedSeats: { increment: 1 } },
        });
      }

      if (check.releasesSeat) {
        const course = await tx.course.findUnique({ where: { id: app.courseId } });
        if (course && course.allocatedSeats > 0) {
          await tx.course.update({
            where: { id: app.courseId },
            data: { allocatedSeats: { decrement: 1 } },
          });
        }
      }

      const nextApp = await tx.application.update({
        where: { id: app.id },
        data: {
          status: body.toStatus,
          ...(body.toStatus === 'REJECTED' && { rejectionReason: body.reason || null }),
          ...(check.allocatesSeat && {
            seatAllocatedAt: new Date(),
            seatCategory: body.seatCategory || app.admissionCategory,
          }),
        },
      });

      await tx.applicationStatusHistory.create({
        data: {
          institutionId: ctx.institutionId,
          applicationId: app.id,
          fromStatus: app.status,
          toStatus: body.toStatus,
          actorId: ctx.userId,
          reason: body.reason || null,
        },
      });

      await tx.notification.create({
        data: {
          institutionId: ctx.institutionId,
          recipientEmail: app.student.email,
          eventType: 'APPLICATION_STATUS_CHANGED',
          channel: 'IN_APP',
          title: `Application ${app.applicationNumber}: ${STATUS_LABELS[body.toStatus]}`,
          message: `${app.student.fullName}'s application moved from ${STATUS_LABELS[app.status]} to ${STATUS_LABELS[body.toStatus]}.`,
          metadata: { applicationId: app.id, fromStatus: app.status, toStatus: body.toStatus },
        },
      });

      return nextApp;
    });

    // Best-effort email notification — honestly tracks SKIPPED/FAILED/SENT
    const emailResult = await sendEmail({
      to: app.student.email,
      subject: `INSCRIVA Update — ${app.applicationNumber} (${STATUS_LABELS[body.toStatus]})`,
      html: `<p>Dear ${app.student.fullName},</p><p>Your application <strong>${app.applicationNumber}</strong> for <strong>${app.course.name}</strong> has been updated to <strong>${STATUS_LABELS[body.toStatus]}</strong>.</p>${body.reason ? `<p>Note: ${body.reason}</p>` : ''}`,
    });

    await prisma.notification.create({
      data: {
        institutionId: ctx.institutionId,
        recipientEmail: app.student.email,
        eventType: 'APPLICATION_STATUS_CHANGED',
        channel: 'EMAIL',
        title: `Email status update: ${STATUS_LABELS[body.toStatus]}`,
        message: body.reason || `Status updated to ${STATUS_LABELS[body.toStatus]}`,
        deliveryStatus: emailResult.status,
        deliveryError: emailResult.error || null,
        sentAt: emailResult.status === 'SENT' ? new Date() : null,
      },
    });

    await recordAuditLog({
      institutionId: ctx.institutionId,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: 'APPLICATION_STATUS_CHANGED',
      targetType: 'Application',
      targetId: app.id,
      metadata: {
        applicationNumber: app.applicationNumber,
        fromStatus: app.status,
        toStatus: body.toStatus,
        allocatesSeat: check.allocatesSeat,
        releasesSeat: check.releasesSeat,
        emailStatus: emailResult.status,
      },
      ipAddress: getClientIp(request),
    });

    return Response.json({ application: updated, emailStatus: emailResult.status });
  } catch (err) {
    return jsonError(err);
  }
}
