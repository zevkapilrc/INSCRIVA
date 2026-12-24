import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { academicYearSchema } from '@/lib/validation';
import { jsonError } from '@/lib/utils';
import { isDevModeActive, getDevStore } from '@/lib/dev-store';

export async function GET() {
  try {
    const ctx = await requireInstitutionContext('applications:read');
    if (isDevModeActive()) {
      const store = getDevStore();
      return Response.json({
        items: store.academicYears.map((ay) => ({
          ...ay,
          _count: {
            applications: store.applications.filter((a) => a.academicYearId === ay.id).length,
            campaigns: store.campaigns.filter((c) => c.academicYearId === ay.id).length,
          },
        })),
      });
    }
    const items = await prisma.academicYear.findMany({
      where: { institutionId: ctx.institutionId },
      orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
      include: { _count: { select: { applications: true, campaigns: true } } },
    });
    return Response.json({ items });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const ctx = await requireInstitutionContext('settings:manage');
    const body = academicYearSchema.parse(await request.json());

    const academicYear = await prisma.$transaction(async (tx) => {
      if (body.isCurrent) {
        await tx.academicYear.updateMany({
          where: { institutionId: ctx.institutionId, isCurrent: true },
          data: { isCurrent: false },
        });
      }
      return tx.academicYear.create({
        data: {
          institutionId: ctx.institutionId,
          name: body.name,
          code: body.code,
          startDate: new Date(body.startDate),
          endDate: new Date(body.endDate),
          isCurrent: body.isCurrent ?? false,
        },
      });
    });

    return Response.json({ academicYear }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
