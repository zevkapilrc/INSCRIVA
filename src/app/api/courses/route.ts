import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { courseSchema } from '@/lib/validation';
import { recordAuditLog } from '@/lib/audit';
import { AppError, getClientIp, jsonError } from '@/lib/utils';
import { isDevModeActive, getDevStore, createDevCourse } from '@/lib/dev-store';

export async function GET() {
  try {
    const ctx = await requireInstitutionContext('applications:read');
    if (isDevModeActive()) {
      const store = getDevStore();
      return Response.json({
        items: store.courses.map((c) => {
          const dept = store.departments.find((d) => d.id === c.departmentId);
          return {
            ...c,
            department: dept ? { id: dept.id, code: dept.code, name: dept.name } : { id: '', code: '', name: '' },
            academicYear: store.academicYears[0] || null,
            _count: { applications: store.applications.filter((a) => a.courseId === c.id).length },
          };
        }),
      });
    }
    const items = await prisma.course.findMany({
      where: { institutionId: ctx.institutionId, deletedAt: null },
      orderBy: { name: 'asc' },
      include: {
        department: { select: { id: true, code: true, name: true } },
        academicYear: { select: { id: true, code: true, name: true } },
        _count: { select: { applications: true } },
      },
    });
    return Response.json({ items });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const ctx = await requireInstitutionContext('courses:manage');
    const body = courseSchema.parse(await request.json());
    if (isDevModeActive()) {
      const course = createDevCourse({
        departmentId: body.departmentId,
        code: body.code,
        name: body.name,
        degreeType: body.degreeType,
        sanctionedSeats: body.sanctionedSeats,
      });
      return Response.json({ course }, { status: 201 });
    }

    const dept = await prisma.department.findFirst({
      where: { id: body.departmentId, institutionId: ctx.institutionId, deletedAt: null },
    });
    if (!dept) throw new AppError('Invalid department for this institution.', 400, 'INVALID_DEPARTMENT');

    const existing = await prisma.course.findUnique({
      where: { institutionId_code: { institutionId: ctx.institutionId, code: body.code } },
    });
    if (existing) throw new AppError(`Course code "${body.code}" already exists.`, 409, 'DUPLICATE_CODE');

    const course = await prisma.course.create({
      data: {
        institutionId: ctx.institutionId,
        departmentId: body.departmentId,
        academicYearId: body.academicYearId || null,
        code: body.code,
        name: body.name,
        degreeType: body.degreeType,
        durationYears: body.durationYears,
        specialization: body.specialization || null,
        sanctionedSeats: body.sanctionedSeats,
        admissionFee: body.admissionFee ?? null,
        isAcceptingApps: body.isAcceptingApps ?? true,
        isActive: body.isActive ?? true,
      },
      include: { department: { select: { id: true, code: true, name: true } } },
    });

    await recordAuditLog({
      institutionId: ctx.institutionId,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: 'COURSE_CREATED',
      targetType: 'Course',
      targetId: course.id,
      metadata: { code: course.code, name: course.name, sanctionedSeats: course.sanctionedSeats },
      ipAddress: getClientIp(request),
    });

    return Response.json({ course }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
