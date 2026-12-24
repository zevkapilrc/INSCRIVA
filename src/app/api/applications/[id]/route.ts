import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { applicationUpdateSchema } from '@/lib/validation';
import { recordAuditLog } from '@/lib/audit';
import { AppError, getClientIp, jsonError } from '@/lib/utils';
import { isDevModeActive, getDevStore, hydrateDevApplication, addDevAudit } from '@/lib/dev-store';

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const ctx = await requireInstitutionContext('applications:read');
    const { id } = await params;

    if (isDevModeActive()) {
      const store = getDevStore();
      const found = store.applications.find((a) => a.id === id);
      if (!found) throw new AppError('Application not found.', 404, 'NOT_FOUND');
      return Response.json({ application: { ...hydrateDevApplication(found), documents: [] } });
    }

    const application = await prisma.application.findFirst({
      where: { id, institutionId: ctx.institutionId, deletedAt: null },
      include: {
        student: true,
        department: true,
        course: true,
        academicYear: true,
        campaign: { select: { id: true, title: true, slug: true } },
        formVersion: { include: { fields: { orderBy: [{ step: 'asc' }, { sortOrder: 'asc' }] } } },
        responses: true,
        documents: {
          where: { deletedAt: null },
          orderBy: { uploadedAt: 'desc' },
          include: {
            verifications: {
              orderBy: { verifiedAt: 'desc' },
              include: { verifier: { select: { id: true, fullName: true, email: true } } },
            },
          },
        },
        statusHistory: {
          orderBy: { createdAt: 'desc' },
          include: { actor: { select: { id: true, fullName: true, email: true } } },
        },
        remarks: {
          orderBy: { createdAt: 'desc' },
          include: { author: { select: { id: true, fullName: true, email: true } } },
        },
        reviews: {
          orderBy: { createdAt: 'desc' },
          include: { reviewer: { select: { id: true, fullName: true, email: true } } },
        },
        assignments: {
          orderBy: { assignedAt: 'desc' },
          include: {
            officer: { select: { id: true, fullName: true, email: true } },
            assignedBy: { select: { id: true, fullName: true } },
          },
        },
      },
    });

    if (!application) {
      throw new AppError('Application not found.', 404, 'NOT_FOUND');
    }

    return Response.json({ application });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    verifySameOrigin(request);
    const ctx = await requireInstitutionContext('applications:update');
    const { id } = await params;
    const body = applicationUpdateSchema.parse(await request.json());

    if (isDevModeActive()) {
      const store = getDevStore();
      const found = store.applications.find((a) => a.id === id);
      if (!found) throw new AppError('Application not found.', 404, 'NOT_FOUND');
      if (body.fullName !== undefined) found.student.fullName = body.fullName;
      if (body.email !== undefined) found.student.email = body.email;
      if (body.phone !== undefined) found.student.phone = body.phone;
      if (body.cgpa !== undefined) found.student.cgpa = body.cgpa;
      if (body.gender !== undefined) found.student.gender = body.gender;
      addDevAudit('APPLICATION_UPDATED', 'Application', id);
      return Response.json({ application: hydrateDevApplication(found) });
    }

    const existing = await prisma.application.findFirst({
      where: { id, institutionId: ctx.institutionId, deletedAt: null },
      select: { id: true, studentId: true },
    });
    if (!existing) throw new AppError('Application not found.', 404, 'NOT_FOUND');

    const updated = await prisma.$transaction(async (tx) => {
      await tx.student.update({
        where: { id: existing.studentId },
        data: {
          ...(body.fullName !== undefined && { fullName: body.fullName }),
          ...(body.regNo !== undefined && { regNo: body.regNo }),
          ...(body.email !== undefined && { email: body.email }),
          ...(body.phone !== undefined && { phone: body.phone }),
          ...(body.gender !== undefined && { gender: body.gender }),
          ...(body.cgpa !== undefined && { cgpa: body.cgpa }),
          ...(body.percentage !== undefined && { percentage: body.percentage }),
          ...(body.previousSchool !== undefined && { previousSchool: body.previousSchool }),
          ...(body.boardUniversity !== undefined && { boardUniversity: body.boardUniversity }),
          ...(body.passingYear !== undefined && { passingYear: body.passingYear }),
          ...(body.district !== undefined && { district: body.district }),
          ...(body.state !== undefined && { state: body.state }),
          ...(body.address !== undefined && { address: body.address }),
          ...(body.guardianName !== undefined && { guardianName: body.guardianName }),
          ...(body.guardianPhone !== undefined && { guardianPhone: body.guardianPhone }),
        },
      });

      return tx.application.update({
        where: { id: existing.id },
        data: {
          ...(body.departmentId && { departmentId: body.departmentId }),
          ...(body.courseId && { courseId: body.courseId }),
          ...(body.specialization !== undefined && { specialization: body.specialization }),
          ...(body.admissionCategory && { admissionCategory: body.admissionCategory }),
        },
        include: { student: true, department: true, course: true },
      });
    });

    await recordAuditLog({
      institutionId: ctx.institutionId,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: 'APPLICATION_UPDATED',
      targetType: 'Application',
      targetId: id,
      metadata: { fields: Object.keys(body) },
      ipAddress: getClientIp(request),
    });

    return Response.json({ application: updated });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(request: Request, { params }: Params) {
  try {
    verifySameOrigin(request);
    const ctx = await requireInstitutionContext('applications:delete');
    const { id } = await params;

    if (isDevModeActive()) {
      const store = getDevStore();
      const idx = store.applications.findIndex((a) => a.id === id);
      if (idx === -1) throw new AppError('Application not found.', 404, 'NOT_FOUND');
      store.applications.splice(idx, 1);
      addDevAudit('APPLICATION_SOFT_DELETED', 'Application', id);
      return Response.json({ ok: true });
    }

    const existing = await prisma.application.findFirst({
      where: { id, institutionId: ctx.institutionId, deletedAt: null },
      select: { id: true, applicationNumber: true },
    });
    if (!existing) throw new AppError('Application not found.', 404, 'NOT_FOUND');

    await prisma.application.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    await recordAuditLog({
      institutionId: ctx.institutionId,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: 'APPLICATION_SOFT_DELETED',
      targetType: 'Application',
      targetId: id,
      metadata: { applicationNumber: existing.applicationNumber },
      ipAddress: getClientIp(request),
    });

    return Response.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
