import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { remarkSchema } from '@/lib/validation';
import { AppError, jsonError } from '@/lib/utils';
import { isDevModeActive, getDevStore } from '@/lib/dev-store';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    verifySameOrigin(request);
    const ctx = await requireInstitutionContext('applications:remark');
    const { id } = await params;
    const body = remarkSchema.parse(await request.json());

    if (isDevModeActive()) {
      const store = getDevStore();
      const app = store.applications.find((a) => a.id === id);
      if (!app) throw new AppError('Application not found.', 404, 'NOT_FOUND');
      const remark = {
        id: `rem-${Date.now()}`,
        content: body.content,
        createdAt: new Date().toISOString(),
        author: { id: ctx.userId, fullName: ctx.fullName, email: ctx.email },
      };
      app.remarks.unshift(remark);
      return Response.json({ remark }, { status: 201 });
    }

    const app = await prisma.application.findFirst({
      where: { id, institutionId: ctx.institutionId, deletedAt: null },
      select: { id: true },
    });
    if (!app) throw new AppError('Application not found.', 404, 'NOT_FOUND');

    const remark = await prisma.adminRemark.create({
      data: {
        institutionId: ctx.institutionId,
        applicationId: app.id,
        authorId: ctx.userId,
        content: body.content,
        isInternal: body.isInternal,
      },
      include: { author: { select: { id: true, fullName: true, email: true } } },
    });

    return Response.json({ remark }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
