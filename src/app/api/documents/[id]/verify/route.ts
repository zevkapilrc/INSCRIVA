import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { documentVerifySchema } from '@/lib/validation';
import { recordAuditLog } from '@/lib/audit';
import { AppError, getClientIp, jsonError } from '@/lib/utils';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    verifySameOrigin(request);
    const ctx = await requireInstitutionContext('documents:verify');
    const { id } = await params;
    const body = documentVerifySchema.parse(await request.json());

    const doc = await prisma.studentDocument.findFirst({
      where: { id, institutionId: ctx.institutionId, deletedAt: null },
      select: { id: true, applicationId: true, documentType: true, student: { select: { email: true, fullName: true } } },
    });
    if (!doc) throw new AppError('Document not found.', 404, 'NOT_FOUND');

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.studentDocument.update({
        where: { id: doc.id },
        data: { verificationStatus: body.status },
      });

      const verification = await tx.documentVerification.create({
        data: {
          institutionId: ctx.institutionId,
          documentId: doc.id,
          verifierId: ctx.userId,
          status: body.status,
          remarks: body.remarks || null,
        },
      });

      await tx.notification.create({
        data: {
          institutionId: ctx.institutionId,
          recipientEmail: doc.student.email,
          eventType: body.status === 'RESUBMISSION_REQUIRED' ? 'DOCUMENT_RESUBMISSION' : 'DOCUMENT_VERIFIED',
          channel: 'IN_APP',
          title: `Document ${doc.documentType}: ${body.status}`,
          message: body.remarks || `${doc.student.fullName}'s ${doc.documentType} marked as ${body.status}.`,
          metadata: { documentId: doc.id, applicationId: doc.applicationId },
        },
      });

      return { updated, verification };
    });

    await recordAuditLog({
      institutionId: ctx.institutionId,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: 'DOCUMENT_VERIFICATION_UPDATED',
      targetType: 'StudentDocument',
      targetId: doc.id,
      metadata: { status: body.status, documentType: doc.documentType },
      ipAddress: getClientIp(request),
    });

    return Response.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
