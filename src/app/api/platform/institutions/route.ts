import { prisma } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/auth';
import { jsonError } from '@/lib/utils';
import { isDevModeActive, getDevStore } from '@/lib/dev-store';

export async function GET() {
  try {
    await requireSuperAdmin();
    if (isDevModeActive()) {
      const store = getDevStore();
      return Response.json({
        institutions: [
          {
            id: store.institution.id,
            name: store.institution.name,
            code: store.institution.code,
            slug: store.institution.slug,
            status: store.institution.status,
            _count: {
              applications: store.applications.length,
              memberships: store.members.length,
              courses: store.courses.length,
              departments: store.departments.length,
            },
          },
        ],
        stats: {
          totalInstitutions: 1,
          activeInstitutions: store.institution.status === 'ACTIVE' ? 1 : 0,
          suspendedInstitutions: store.institution.status === 'SUSPENDED' ? 1 : 0,
          totalUsers: store.members.length,
          totalApplications: store.applications.length,
        },
      });
    }
    const [institutions, totalUsers, totalApplications] = await Promise.all([
      prisma.institution.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: { applications: true, memberships: true, courses: true, departments: true },
          },
        },
      }),
      prisma.platformUser.count({ where: { deletedAt: null } }),
      prisma.application.count({ where: { deletedAt: null } }),
    ]);

    return Response.json({
      institutions,
      stats: {
        totalInstitutions: institutions.length,
        activeInstitutions: institutions.filter((i) => i.status === 'ACTIVE').length,
        suspendedInstitutions: institutions.filter((i) => i.status === 'SUSPENDED').length,
        totalUsers,
        totalApplications,
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
