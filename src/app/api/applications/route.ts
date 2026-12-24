import type { Prisma, ApplicationStatus } from '@prisma/client';
import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { applicationCreateSchema } from '@/lib/validation';
import { recordAuditLog } from '@/lib/audit';
import { AppError, formatApplicationId, getClientIp, jsonError } from '@/lib/utils';
import {
  isDevModeActive,
  getDevStore,
  hydrateDevApplication,
  createDevApplication,
} from '@/lib/dev-store';

export async function GET(request: Request) {
  try {
    const ctx = await requireInstitutionContext('applications:read');
    const url = new URL(request.url);

    const q = url.searchParams.get('q')?.trim() || '';
    const status = url.searchParams.get('status')?.trim() || '';
    const departmentId = url.searchParams.get('departmentId')?.trim() || '';
    const courseId = url.searchParams.get('courseId')?.trim() || '';
    const academicYearId = url.searchParams.get('academicYearId')?.trim() || '';
    const assignedTo = url.searchParams.get('assignedTo')?.trim() || '';
    const sort = url.searchParams.get('sort') || 'newest';
    const page = Math.max(1, Number(url.searchParams.get('page') || 1));
    const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize') || 20)));

    if (isDevModeActive()) {
      const store = getDevStore();
      const ql = q.toLowerCase();
      let list = store.applications.map(hydrateDevApplication);
      if (status) list = list.filter((a) => a.status === status);
      if (departmentId) list = list.filter((a) => a.departmentId === departmentId);
      if (courseId) list = list.filter((a) => a.courseId === courseId);
      if (academicYearId) list = list.filter((a) => a.academicYearId === academicYearId);
      if (ql) {
        list = list.filter((a) =>
          [a.applicationNumber, a.student.fullName, a.student.email, a.student.phone, a.student.regNo || '', a.course.name, a.department.code]
            .join(' ')
            .toLowerCase()
            .includes(ql),
        );
      }
      if (sort === 'name') list.sort((a, b) => a.student.fullName.localeCompare(b.student.fullName));
      else if (sort === 'cgpa') list.sort((a, b) => (b.student.cgpa ?? 0) - (a.student.cgpa ?? 0));
      else if (sort === 'oldest') list.sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
      else list.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

      const total = list.length;
      return Response.json({
        items: list.slice((page - 1) * pageSize, page * pageSize),
        pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
      });
    }

    const where: Prisma.ApplicationWhereInput = {
      institutionId: ctx.institutionId,
      deletedAt: null,
    };

    if (status) where.status = status as ApplicationStatus;
    if (departmentId) where.departmentId = departmentId;
    if (courseId) where.courseId = courseId;
    if (academicYearId) where.academicYearId = academicYearId;
    if (assignedTo) {
      where.assignments = { some: { officerId: assignedTo, unassignedAt: null } };
    }
    if (q) {
      where.OR = [
        { applicationNumber: { contains: q, mode: 'insensitive' } },
        { student: { fullName: { contains: q, mode: 'insensitive' } } },
        { student: { email: { contains: q, mode: 'insensitive' } } },
        { student: { phone: { contains: q, mode: 'insensitive' } } },
        { student: { regNo: { contains: q, mode: 'insensitive' } } },
        { course: { name: { contains: q, mode: 'insensitive' } } },
        { department: { code: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const orderBy: Prisma.ApplicationOrderByWithRelationInput =
      sort === 'name'
        ? { student: { fullName: 'asc' } }
        : sort === 'cgpa'
          ? { student: { cgpa: 'desc' } }
          : sort === 'oldest'
            ? { submittedAt: 'asc' }
            : { submittedAt: 'desc' };

    const [total, items] = await Promise.all([
      prisma.application.count({ where }),
      prisma.application.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          student: {
            select: {
              id: true,
              regNo: true,
              fullName: true,
              email: true,
              phone: true,
              gender: true,
              cgpa: true,
              percentage: true,
              district: true,
              state: true,
            },
          },
          department: { select: { id: true, code: true, name: true } },
          course: { select: { id: true, code: true, name: true } },
          academicYear: { select: { id: true, code: true, name: true } },
          assignments: {
            where: { unassignedAt: null },
            include: { officer: { select: { id: true, fullName: true, email: true } } },
            take: 1,
          },
          _count: { select: { documents: true, remarks: true } },
        },
      }),
    ]);

    return Response.json({
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const ctx = await requireInstitutionContext('applications:create');
    const body = applicationCreateSchema.parse(await request.json());

    if (isDevModeActive()) {
      const created = createDevApplication({
        fullName: body.fullName,
        regNo: body.regNo || null,
        email: body.email,
        phone: body.phone,
        gender: body.gender || null,
        cgpa: body.cgpa ?? null,
        percentage: body.percentage ?? null,
        departmentId: body.departmentId,
        courseId: body.courseId,
        academicYearId: body.academicYearId,
        admissionCategory: body.admissionCategory,
        previousSchool: body.previousSchool || null,
        passingYear: body.passingYear ?? null,
      });
      return Response.json({ application: created }, { status: 201 });
    }

    // Idempotency check
    if (body.idempotencyKey) {
      const existing = await prisma.application.findUnique({
        where: {
          institutionId_idempotencyKey: {
            institutionId: ctx.institutionId,
            idempotencyKey: body.idempotencyKey,
          },
        },
        include: { student: true, department: true, course: true },
      });
      if (existing) return Response.json({ application: existing, deduplicated: true });
    }

    // Validate relational references belong to the same institution (tenant isolation)
    const [dept, course, ay] = await Promise.all([
      prisma.department.findFirst({ where: { id: body.departmentId, institutionId: ctx.institutionId, deletedAt: null } }),
      prisma.course.findFirst({ where: { id: body.courseId, institutionId: ctx.institutionId, deletedAt: null } }),
      prisma.academicYear.findFirst({ where: { id: body.academicYearId, institutionId: ctx.institutionId } }),
    ]);

    if (!dept) throw new AppError('Invalid department for this institution.', 400, 'INVALID_DEPARTMENT');
    if (!course) throw new AppError('Invalid course for this institution.', 400, 'INVALID_COURSE');
    if (!ay) throw new AppError('Invalid academic year for this institution.', 400, 'INVALID_ACADEMIC_YEAR');

    // Duplicate application check within same institution + course + academic year + email
    const settings = await prisma.institutionSettings.findUnique({ where: { institutionId: ctx.institutionId } });
    if (!settings?.allowDuplicateEmail) {
      const duplicate = await prisma.application.findFirst({
        where: {
          institutionId: ctx.institutionId,
          academicYearId: body.academicYearId,
          courseId: body.courseId,
          deletedAt: null,
          student: { email: body.email },
        },
        select: { applicationNumber: true },
      });
      if (duplicate) {
        throw new AppError(
          `Duplicate application detected: ${body.email} has already applied for this course (${duplicate.applicationNumber}).`,
          409,
          'DUPLICATE_APPLICATION',
        );
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      // Atomic sequential Application ID increment
      const updatedSettings = await tx.institutionSettings.upsert({
        where: { institutionId: ctx.institutionId },
        create: { institutionId: ctx.institutionId, applicationIdSeq: 1 },
        update: { applicationIdSeq: { increment: 1 } },
      });

      const applicationNumber = formatApplicationId(
        updatedSettings.applicationIdPrefix,
        updatedSettings.applicationIdSeq,
      );

      const student = await tx.student.create({
        data: {
          institutionId: ctx.institutionId,
          regNo: body.regNo || null,
          fullName: body.fullName,
          dateOfBirth: body.dateOfBirth ? new Date(body.dateOfBirth) : null,
          gender: body.gender || null,
          email: body.email,
          phone: body.phone,
          alternatePhone: body.alternatePhone || null,
          address: body.address || null,
          district: body.district || null,
          state: body.state || null,
          postalCode: body.postalCode || null,
          nationality: body.nationality || null,
          guardianName: body.guardianName || null,
          guardianPhone: body.guardianPhone || null,
          emergencyContact: body.emergencyContact || null,
          previousSchool: body.previousSchool || null,
          boardUniversity: body.boardUniversity || null,
          qualification: body.qualification || null,
          passingYear: body.passingYear ?? null,
          marksObtained: body.marksObtained ?? null,
          maxMarks: body.maxMarks ?? null,
          percentage: body.percentage ?? null,
          cgpa: body.cgpa ?? null,
        },
      });

      const application = await tx.application.create({
        data: {
          institutionId: ctx.institutionId,
          applicationNumber,
          studentId: student.id,
          academicYearId: body.academicYearId,
          campaignId: body.campaignId || null,
          departmentId: body.departmentId,
          courseId: body.courseId,
          formVersionId: body.formVersionId || null,
          specialization: body.specialization || null,
          admissionCategory: body.admissionCategory || 'GENERAL',
          source: body.source || 'ADMIN_ENTRY',
          idempotencyKey: body.idempotencyKey || null,
          status: 'SUBMITTED',
          statusHistory: {
            create: {
              institutionId: ctx.institutionId,
              fromStatus: null,
              toStatus: 'SUBMITTED',
              actorId: ctx.userId,
              reason: 'Application created',
            },
          },
        },
        include: {
          student: true,
          department: { select: { id: true, code: true, name: true } },
          course: { select: { id: true, code: true, name: true } },
          academicYear: { select: { id: true, code: true, name: true } },
        },
      });

      if (body.consentAccepted) {
        await tx.studentConsent.create({
          data: {
            institutionId: ctx.institutionId,
            studentId: student.id,
            applicationId: application.id,
            purpose: 'ADMISSION_PROCESSING',
            consentText: 'Student consented to data processing for admission evaluation.',
            granted: true,
            ipAddress: getClientIp(request),
            userAgent: request.headers.get('user-agent')?.slice(0, 255) || null,
          },
        });
      }

      return application;
    });

    await recordAuditLog({
      institutionId: ctx.institutionId,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: 'APPLICATION_CREATED',
      targetType: 'Application',
      targetId: created.id,
      metadata: { applicationNumber: created.applicationNumber, courseId: created.courseId },
      ipAddress: getClientIp(request),
    });

    return Response.json({ application: created }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
