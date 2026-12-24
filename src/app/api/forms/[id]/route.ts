import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { formFieldSchema } from '@/lib/validation';
import { recordAuditLog } from '@/lib/audit';
import { AppError, getClientIp, jsonError } from '@/lib/utils';
import { computeSchemaHash } from '@/lib/hash';
import { isDevModeActive, getDevStore, addDevAudit } from '@/lib/dev-store';

type Params = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  title: z.string().trim().min(3).max(140).optional(),
  description: z.string().trim().max(1000).optional().nullable(),
  isPublished: z.boolean().optional(),
  closesAt: z.string().optional().nullable(),
  confirmationMessage: z.string().trim().max(1000).optional().nullable(),
  fields: z.array(formFieldSchema).min(1).optional(),
});

export async function GET(_request: Request, { params }: Params) {
  try {
    const ctx = await requireInstitutionContext('applications:read');
    const { id } = await params;

    const form = await prisma.admissionForm.findFirst({
      where: { id, institutionId: ctx.institutionId, deletedAt: null },
      include: {
        versions: {
          orderBy: { version: 'desc' },
          include: {
            fields: { orderBy: [{ step: 'asc' }, { sortOrder: 'asc' }] },
            _count: { select: { applications: true } },
          },
        },
      },
    });
    if (!form) throw new AppError('Form not found.', 404, 'NOT_FOUND');

    return Response.json({ form });
  } catch (err) {
    return jsonError(err);
  }
}

/**
 * Updating a form's fields ALWAYS creates a new immutable AdmissionFormVersion
 * so historical submitted applications retain their exact original schema & answers.
 */
export async function PATCH(request: Request, { params }: Params) {
  try {
    verifySameOrigin(request);
    const ctx = await requireInstitutionContext('forms:manage');
    const { id } = await params;
    const body = patchSchema.parse(await request.json());
    if (isDevModeActive()) {
      const form = getDevStore().forms.find((f) => f.id === id);
      if (!form) throw new AppError('Form not found.', 404, 'NOT_FOUND');
      if (body.isPublished !== undefined) form.isPublished = body.isPublished;
      if (body.title !== undefined) form.title = body.title;
      addDevAudit('FORM_UPDATED', 'AdmissionForm', id, ctx.email);
      return Response.json({ form, newVersionNumber: null });
    }

    const existing = await prisma.admissionForm.findFirst({
      where: { id, institutionId: ctx.institutionId, deletedAt: null },
      include: { versions: { orderBy: { version: 'desc' }, take: 1 } },
    });
    if (!existing) throw new AppError('Form not found.', 404, 'NOT_FOUND');

    const latestVersion = existing.versions[0];

    const result = await prisma.$transaction(async (tx) => {
      let targetVersionId = latestVersion?.id ?? null;
      let newVersionNumber: number | null = null;

      if (body.fields) {
        newVersionNumber = (latestVersion?.version ?? 0) + 1;
        const createdVersion = await tx.admissionFormVersion.create({
          data: {
            formId: existing.id,
            version: newVersionNumber,
            title: body.title ?? existing.title,
            description: body.description ?? existing.description,
            isPublished: body.isPublished ?? existing.isPublished,
            publishedAt: body.isPublished ? new Date() : null,
            schemaHash: computeSchemaHash(body.fields),
            fields: {
              create: body.fields.map((f, idx) => ({
                fieldKey: f.fieldKey,
                label: f.label,
                description: f.description || null,
                placeholder: f.placeholder || null,
                type: f.type,
                step: f.step,
                section: f.section,
                sortOrder: f.sortOrder ?? idx,
                required: f.required,
                options: (f.options ?? undefined) as Prisma.InputJsonValue | undefined,
                validationRules: (f.validationRules ?? undefined) as Prisma.InputJsonValue | undefined,
                conditionalLogic: (f.conditionalLogic ?? undefined) as Prisma.InputJsonValue | undefined,
                courseId: f.courseId || null,
              })),
            },
          },
        });
        targetVersionId = createdVersion.id;
      }

      const form = await tx.admissionForm.update({
        where: { id: existing.id },
        data: {
          ...(body.title !== undefined && { title: body.title }),
          ...(body.description !== undefined && { description: body.description }),
          ...(body.isPublished !== undefined && { isPublished: body.isPublished }),
          ...(body.closesAt !== undefined && { closesAt: body.closesAt ? new Date(body.closesAt) : null }),
          ...(body.confirmationMessage !== undefined && { confirmationMessage: body.confirmationMessage }),
          ...(body.isPublished && targetVersionId && { publishedVersionId: targetVersionId }),
        },
        include: {
          versions: {
            orderBy: { version: 'desc' },
            take: 3,
            include: { fields: { orderBy: [{ step: 'asc' }, { sortOrder: 'asc' }] } },
          },
        },
      });

      return { form, newVersionNumber };
    });

    await recordAuditLog({
      institutionId: ctx.institutionId,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: result.newVersionNumber ? 'FORM_VERSION_PUBLISHED' : 'FORM_UPDATED',
      targetType: 'AdmissionForm',
      targetId: id,
      metadata: { newVersionNumber: result.newVersionNumber, isPublished: result.form.isPublished },
      ipAddress: getClientIp(request),
    });

    return Response.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
