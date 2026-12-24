import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireAuth, verifySameOrigin } from '@/lib/auth';
import { AppError, jsonError } from '@/lib/utils';

const schema = z.object({ institutionId: z.string().min(1) });

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const ctx = await requireAuth();
    const { institutionId } = schema.parse(await request.json());

    if (!ctx.isSuperAdmin) {
      const hasMembership = ctx.memberships.some((m) => m.institutionId === institutionId);
      if (!hasMembership) {
        throw new AppError('You do not have access to that institution workspace.', 403, 'TENANT_FORBIDDEN');
      }
    }

    await prisma.session.update({
      where: { id: ctx.sessionId },
      data: { institutionId },
    });

    return Response.json({ activeInstitutionId: institutionId });
  } catch (err) {
    return jsonError(err);
  }
}
