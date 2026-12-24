import { prisma } from '@/lib/db';
import { requireInstitutionContext } from '@/lib/auth';
import { readPrivateObject } from '@/lib/storage';
import { recordAuditLog } from '@/lib/audit';
import { AppError, getClientIp, jsonError } from '@/lib/utils';

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    const ctx = await requireInstitutionContext('documents:read');
    const { id } = await params;

    const doc = await prisma.studentDocument.findFirst({
      where: { id, institutionId: ctx.institutionId, deletedAt: null },
    });
    if (!doc) throw new AppError('Document not found.', 404, 'NOT_FOUND');

    const buffer = await readPrivateObject(doc.storageKey);

    await recordAuditLog({
      institutionId: ctx.institutionId,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: 'DOCUMENT_DOWNLOADED',
      targetType: 'StudentDocument',
      targetId: doc.id,
      metadata: { documentType: doc.documentType },
      ipAddress: getClientIp(request),
    });

    const safeName = doc.originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': doc.mimeType,
        'Content-Disposition': `private; filename="${safeName}"`,
        'Cache-Control': 'no-store, private',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
