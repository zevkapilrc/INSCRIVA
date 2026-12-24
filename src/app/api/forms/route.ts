import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { formCreateSchema } from '@/lib/validation';
import { recordAuditLog } from '@/lib/audit';
import { getClientIp, jsonError, slugify } from '@/lib/utils';
import { computeSchemaHash } from '@/lib/hash';
import { isDevModeActive, getDevStore, addDevAudit } from '@/lib/dev-store';

export async function GET() {
  try {
    const ctx = await requireInstitutionContext('applications:read');
    if (isDevModeActive()) {
      return Response.json({ items: getDevStore().forms });
    }
    const items = await prisma.admissionForm.findMany({
      where: { institutionId: ctx.institutionId, deletedAt: null },
      orderBy: { updatedAt: 'desc' },
      include: {
        campaign: { select: { id: true, title: true, slug: true } },
        versions: {
          orderBy: { version: 'desc' },
          take: 1,
          include: {
            fields: { orderBy: [{ step: 'asc' }, { sortOrder: 'asc' }] },
            _count: { select: { applications: true } },
          },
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
    const ctx = await requireInstitutionContext('forms:manage');
    const body = formCreateSchema.parse(await request.json());
    const slug = body.slug || slugify(body.title);
    if (isDevModeActive()) {
      const store = getDevStore();
      const form = {
        id: `dev-form-${Date.now()}`,
        title: body.title,
        slug,
        description: body.description || null,
        isPublished: false,
        versions: [
          {
            id: `dev-form-v-${Date.now()}`,
            version: 1,
            fields: body.fields.map((f, i) => ({
              fieldKey: f.fieldKey,
              label: f.label,
              type: f.type,
              step: f.step,
              section: f.section,
              sortOrder: f.sortOrder ?? i,
              required: f.required,
              options: f.options ?? undefined,
            })),
            _count: { applications: 0 },
          },
        ],
      };
      store.forms.unshift(form);
      addDevAudit('FORM_CREATED', 'AdmissionForm', form.id, ctx.email);
      return Response.json({ form, version: form.versions[0] }, { status: 201 });
    }

    const created = await prisma.$transaction(async (tx) => {
      const form = await tx.admissionForm.create({
        data: {
          institutionId: ctx.institutionId,
          campaignId: body.campaignId || null,
          title: body.title,
          slug,
          description: body.description || null,
          closesAt: body.closesAt ? new Date(body.closesAt) : null,
          confirmationMessage: body.confirmationMessage || null,
          isPublished: false,
        },
      });

      const version = await tx.admissionFormVersion.create({
        data: {
          formId: form.id,
          version: 1,
          title: body.title,
          description: body.description || null,
          isPublished: false,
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
        include: { fields: true },
      });

      return { form, version };
    });

    await recordAuditLog({
      institutionId: ctx.institutionId,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: 'FORM_CREATED',
      targetType: 'AdmissionForm',
      targetId: created.form.id,
      metadata: { title: created.form.title, version: 1, fieldCount: body.fields.length },
      ipAddress: getClientIp(request),
    });

    return Response.json(created, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
