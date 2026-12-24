import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { campaignSchema } from '@/lib/validation';
import { AppError, jsonError, slugify } from '@/lib/utils';

export async function GET() {
  try {
    const ctx = await requireInstitutionContext('applications:read');
    const items = await prisma.admissionCampaign.findMany({
      where: { institutionId: ctx.institutionId, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      include: {
        academicYear: { select: { id: true, name: true, code: true } },
        _count: { select: { applications: true, forms: true } },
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
    const ctx = await requireInstitutionContext('campaigns:manage');
    const body = campaignSchema.parse(await request.json());

    const ay = await prisma.academicYear.findFirst({
      where: { id: body.academicYearId, institutionId: ctx.institutionId },
    });
    if (!ay) throw new AppError('Invalid academic year.', 400, 'INVALID_ACADEMIC_YEAR');

    const slug = body.slug || slugify(body.title);
    const campaign = await prisma.admissionCampaign.create({
      data: {
        institutionId: ctx.institutionId,
        academicYearId: body.academicYearId,
        title: body.title,
        slug,
        description: body.description || null,
        status: body.status || 'DRAFT',
        opensAt: body.opensAt ? new Date(body.opensAt) : null,
        closesAt: body.closesAt ? new Date(body.closesAt) : null,
        confirmationMessage: body.confirmationMessage || null,
      },
    });

    return Response.json({ campaign }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
