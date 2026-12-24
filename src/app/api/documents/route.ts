import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { detectMimeFromBuffer, MAX_UPLOAD_BYTES, storePrivateObject } from '@/lib/storage';
import { recordAuditLog } from '@/lib/audit';
import { AppError, getClientIp, jsonError } from '@/lib/utils';
import { isDevModeActive, getDevStore } from '@/lib/dev-store';

export async function GET(request: Request) {
  try {
    const ctx = await requireInstitutionContext('documents:read');
    const url = new URL(request.url);
    const status = url.searchParams.get('status') || '';
    const applicationId = url.searchParams.get('applicationId') || '';

    if (isDevModeActive()) {
      let items = getDevStore().documents;
      if (status) items = items.filter((d) => d.verificationStatus === status);
      return Response.json({ items });
    }

    const items = await prisma.studentDocument.findMany({
      where: {
        institutionId: ctx.institutionId,
        deletedAt: null,
        ...(status && { verificationStatus: status as 'PENDING' | 'VERIFIED' | 'REJECTED' | 'RESUBMISSION_REQUIRED' }),
        ...(applicationId && { applicationId }),
      },
      orderBy: { uploadedAt: 'desc' },
      take: 100,
      include: {
        student: { select: { id: true, fullName: true, email: true } },
        application: { select: { id: true, applicationNumber: true, status: true } },
        verifications: {
          orderBy: { verifiedAt: 'desc' },
          take: 1,
          include: { verifier: { select: { id: true, fullName: true } } },
        },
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
    const ctx = await requireInstitutionContext('documents:upload');
    const formData = await request.formData();

    const file = formData.get('file');
    const applicationId = String(formData.get('applicationId') || '');
    const documentType = String(formData.get('documentType') || 'OTHER');

    if (!(file instanceof File)) {
      throw new AppError('No file provided.', 400, 'MISSING_FILE');
    }
    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      throw new AppError(`File size must be between 1 byte and ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`, 400, 'INVALID_SIZE');
    }

    const app = await prisma.application.findFirst({
      where: { id: applicationId, institutionId: ctx.institutionId, deletedAt: null },
      select: { id: true, studentId: true },
    });
    if (!app) throw new AppError('Application not found for this institution.', 404, 'NOT_FOUND');

    const buffer = Buffer.from(await file.arrayBuffer());
    // Content-based magic-byte validation (never trust extension alone)
    const detected = detectMimeFromBuffer(buffer);
    if (!detected) {
      throw new AppError('Unsupported file content. Allowed types: PDF, PNG, JPEG, WebP.', 400, 'INVALID_FILE_CONTENT');
    }

    const { storageKey, checksumSha256 } = await storePrivateObject(ctx.institutionId, buffer, detected.ext);

    const doc = await prisma.studentDocument.create({
      data: {
        institutionId: ctx.institutionId,
        studentId: app.studentId,
        applicationId: app.id,
        documentType,
        originalName: file.name.slice(0, 180),
        storageKey,
        mimeType: detected.mime,
        sizeBytes: buffer.length,
        checksumSha256,
        verificationStatus: 'PENDING',
      },
    });

    await recordAuditLog({
      institutionId: ctx.institutionId,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: 'DOCUMENT_UPLOADED',
      targetType: 'StudentDocument',
      targetId: doc.id,
      metadata: { documentType, mimeType: detected.mime, sizeBytes: buffer.length },
      ipAddress: getClientIp(request),
    });

    return Response.json({ document: doc }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
