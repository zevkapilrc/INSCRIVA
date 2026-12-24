import { prisma } from '@/lib/db';
import { requireInstitutionContext } from '@/lib/auth';
import { jsonError } from '@/lib/utils';

/**
 * Backwards-compatible v1 endpoint mapped to the real PostgreSQL Application/Student tables.
 */
export async function GET() {
  try {
    const ctx = await requireInstitutionContext('applications:read');
    const apps = await prisma.application.findMany({
      where: { institutionId: ctx.institutionId, deletedAt: null },
      orderBy: { submittedAt: 'desc' },
      take: 200,
      include: {
        student: true,
        department: { select: { code: true } },
      },
    });

    return Response.json(
      apps.map((a) => ({
        id: a.id,
        application_number: a.applicationNumber,
        reg_no: a.student.regNo || a.applicationNumber,
        name: a.student.fullName,
        email: a.student.email,
        phone: a.student.phone,
        department: a.department.code,
        year: '1',
        cgpa: a.student.cgpa ?? 0,
        gender: a.student.gender || '',
        status: a.status,
      })),
    );
  } catch (err) {
    return jsonError(err);
  }
}
