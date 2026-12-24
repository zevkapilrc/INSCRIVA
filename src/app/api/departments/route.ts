import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { departmentSchema } from '@/lib/validation';
import { recordAuditLog } from '@/lib/audit';
import { AppError, getClientIp, jsonError } from '@/lib/utils';
import { isDevModeActive, getDevStore, createDevDepartment } from '@/lib/dev-store';

export async function GET() {
  try {
    const ctx = await requireInstitutionContext('applications:read');
    if (isDevModeActive()) {
      const store = getDevStore();
      return Response.json({
        items: store.departments.map((d) => ({
          ...d,
          _count: {
            courses: store.courses.filter((c) => c.departmentId === d.id).length,
            applications: store.applications.filter((a) => a.departmentId === d.id).length,
          },
        })),
      });
    }
    const items = await prisma.department.findMany({
      where: { institutionId: ctx.institutionId, deletedAt: null },
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { courses: true, applications: true } },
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
    const ctx = await requireInstitutionContext('departments:manage');
    const body = departmentSchema.parse(await request.json());
    if (isDevModeActive()) {
      const department = createDevDepartment(body.code, body.name);
      return Response.json({ department }, { status: 201 });
    }

    const existing = await prisma.department.findUnique({
      where: { institutionId_code: { institutionId: ctx.institutionId, code: body.code } },
    });
    if (existing) throw new AppError(`Department code "${body.code}" already exists.`, 409, 'DUPLICATE_CODE');

    const department = await prisma.department.create({
      data: {
        institutionId: ctx.institutionId,
        code: body.code,
        name: body.name,
        description: body.description || null,
        headName: body.headName || null,
        headEmail: body.headEmail || null,
        isActive: body.isActive ?? true,
      },
    });

    await recordAuditLog({
      institutionId: ctx.institutionId,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: 'DEPARTMENT_CREATED',
      targetType: 'Department',
      targetId: department.id,
      metadata: { code: department.code, name: department.name },
      ipAddress: getClientIp(request),
    });

    return Response.json({ department }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
