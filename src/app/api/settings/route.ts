import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import { getClientIp, jsonError } from '@/lib/utils';
import { isDevModeActive, getDevStore, addDevAudit } from '@/lib/dev-store';

const patchSchema = z.object({
  name: z.string().trim().min(3).max(120).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().max(24).optional().nullable(),
  website: z.string().trim().max(200).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  city: z.string().trim().max(60).optional().nullable(),
  state: z.string().trim().max(60).optional().nullable(),
  timeZone: z.string().trim().max(60).optional(),
  dateFormat: z.string().trim().max(24).optional(),
  applicationIdPrefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,8}$/).optional(),
  requireGender: z.boolean().optional(),
  requireNationality: z.boolean().optional(),
  confirmationMessage: z.string().trim().max(1000).optional(),
  retentionDays: z.coerce.number().int().min(30).max(3650).optional(),
});

export async function GET() {
  try {
    const ctx = await requireInstitutionContext('settings:manage');
    if (isDevModeActive()) {
      return Response.json({ institution: getDevStore().institution });
    }
    const institution = await prisma.institution.findUnique({
      where: { id: ctx.institutionId },
      include: { settings: true },
    });
    return Response.json({ institution });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    verifySameOrigin(request);
    const ctx = await requireInstitutionContext('settings:manage');
    const body = patchSchema.parse(await request.json());
    if (isDevModeActive()) {
      const inst = getDevStore().institution;
      if (body.name) inst.name = body.name;
      if (body.email) inst.email = body.email;
      if (body.applicationIdPrefix) inst.settings.applicationIdPrefix = body.applicationIdPrefix;
      if (body.timeZone) inst.settings.timeZone = body.timeZone;
      if (body.confirmationMessage) inst.settings.confirmationMessage = body.confirmationMessage;
      addDevAudit('SETTINGS_UPDATED', 'InstitutionSettings', inst.id, ctx.email);
      return Response.json({ institution: inst });
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.institution.update({
        where: { id: ctx.institutionId },
        data: {
          ...(body.name && { name: body.name }),
          ...(body.email && { email: body.email }),
          ...(body.phone !== undefined && { phone: body.phone }),
          ...(body.website !== undefined && { website: body.website }),
          ...(body.address !== undefined && { address: body.address }),
          ...(body.city !== undefined && { city: body.city }),
          ...(body.state !== undefined && { state: body.state }),
        },
      });

      await tx.institutionSettings.upsert({
        where: { institutionId: ctx.institutionId },
        create: { institutionId: ctx.institutionId },
        update: {
          ...(body.timeZone && { timeZone: body.timeZone }),
          ...(body.dateFormat && { dateFormat: body.dateFormat }),
          ...(body.applicationIdPrefix && { applicationIdPrefix: body.applicationIdPrefix }),
          ...(body.requireGender !== undefined && { requireGender: body.requireGender }),
          ...(body.requireNationality !== undefined && { requireNationality: body.requireNationality }),
          ...(body.confirmationMessage && { confirmationMessage: body.confirmationMessage }),
          ...(body.retentionDays !== undefined && { retentionDays: body.retentionDays }),
        },
      });

      return tx.institution.findUnique({
        where: { id: ctx.institutionId },
        include: { settings: true },
      });
    });

    await recordAuditLog({
      institutionId: ctx.institutionId,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: 'SETTINGS_UPDATED',
      targetType: 'InstitutionSettings',
      targetId: ctx.institutionId,
      metadata: { updatedFields: Object.keys(body) },
      ipAddress: getClientIp(request),
    });

    return Response.json({ institution: updated });
  } catch (err) {
    return jsonError(err);
  }
}
