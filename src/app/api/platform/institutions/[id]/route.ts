import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireSuperAdmin, verifySameOrigin } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import { getClientIp, jsonError } from '@/lib/utils';

type Params = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  status: z.enum(['PENDING', 'ACTIVE', 'SUSPENDED', 'ARCHIVED']),
});

export async function PATCH(request: Request, { params }: Params) {
  try {
    verifySameOrigin(request);
    const ctx = await requireSuperAdmin();
    const { id } = await params;
    const body = patchSchema.parse(await request.json());

    const institution = await prisma.institution.update({
      where: { id },
      data: { status: body.status },
      select: { id: true, name: true, code: true, status: true },
    });

    await recordAuditLog({
      institutionId: id,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: 'PLATFORM_INSTITUTION_STATUS_CHANGED',
      targetType: 'Institution',
      targetId: id,
      metadata: { status: body.status },
      ipAddress: getClientIp(request),
    });

    return Response.json({ institution });
  } catch (err) {
    return jsonError(err);
  }
}
