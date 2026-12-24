import { prisma } from '@/lib/db';
import { createSession, hashPassword, verifySameOrigin } from '@/lib/auth';
import { registerInstitutionSchema } from '@/lib/validation';
import { DEFAULT_WORKFLOW_STAGES, DEFAULT_TRANSITIONS } from '@/lib/workflow';
import { recordAuditLog } from '@/lib/audit';
import { checkRateLimit } from '@/lib/rate-limit';
import { AppError, getClientIp, jsonError, slugify } from '@/lib/utils';

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const ip = getClientIp(request);
    const rl = checkRateLimit(`register-inst:${ip}`, 10, 60_000 * 10);
    if (!rl.allowed) {
      throw new AppError('Too many registration attempts. Please try again later.', 429, 'RATE_LIMITED');
    }

    const body = registerInstitutionSchema.parse(await request.json());
    const slug = slugify(body.institutionName);

    const existingUser = await prisma.platformUser.findUnique({ where: { email: body.adminEmail } });
    if (existingUser) {
      throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
    }

    const existingInst = await prisma.institution.findFirst({
      where: { OR: [{ slug }, { code: body.institutionCode }] },
    });
    if (existingInst) {
      throw new AppError('An institution with this name or code is already registered.', 409, 'INSTITUTION_EXISTS');
    }

    const passwordHash = await hashPassword(body.adminPassword);

    const result = await prisma.$transaction(async (tx) => {
      const institution = await tx.institution.create({
        data: {
          slug,
          code: body.institutionCode,
          name: body.institutionName,
          email: body.institutionEmail,
          phone: body.phone || null,
          city: body.city || null,
          state: body.state || null,
          status: 'ACTIVE',
          settings: {
            create: {
              applicationIdPrefix: body.institutionCode.slice(0, 5),
              timeZone: 'Asia/Kolkata',
            },
          },
        },
      });

      const user = await tx.platformUser.create({
        data: {
          email: body.adminEmail,
          passwordHash,
          fullName: body.adminName,
          isSuperAdmin: false,
          isActive: true,
        },
      });

      await tx.institutionMembership.create({
        data: {
          institutionId: institution.id,
          userId: user.id,
          role: 'INSTITUTION_ADMIN',
          status: 'ACTIVE',
        },
      });

      // Provision default workflow stages
      const stageMap = new Map<string, string>();
      for (const s of DEFAULT_WORKFLOW_STAGES) {
        const created = await tx.workflowStage.create({
          data: {
            institutionId: institution.id,
            statusKey: s.statusKey,
            label: s.label,
            description: s.description,
            sortOrder: s.sortOrder,
            isTerminal: s.isTerminal,
            slaHours: s.slaHours,
            allowedRoles: s.allowedRoles,
          },
        });
        stageMap.set(s.statusKey, created.id);
      }

      for (const [fromKey, targets] of Object.entries(DEFAULT_TRANSITIONS)) {
        const fromStageId = stageMap.get(fromKey);
        if (!fromStageId) continue;
        for (const toKey of targets) {
          const toStageId = stageMap.get(toKey);
          if (!toStageId) continue;
          await tx.workflowTransition.create({
            data: {
              institutionId: institution.id,
              fromStageId,
              toStageId,
              requiresReason: toKey === 'REJECTED' || toKey === 'WITHDRAWN',
              allocatesSeat: toKey === 'ENROLLMENT_CONFIRMED',
              releasesSeat: fromKey === 'ENROLLMENT_CONFIRMED' && toKey === 'WITHDRAWN',
              allowedRoles: ['INSTITUTION_ADMIN', 'ADMISSION_OFFICER'],
            },
          });
        }
      }

      // Default current academic year
      const year = new Date().getFullYear();
      await tx.academicYear.create({
        data: {
          institutionId: institution.id,
          name: `${year}–${year + 1}`,
          code: `AY${year}-${String(year + 1).slice(-2)}`,
          startDate: new Date(`${year}-06-01`),
          endDate: new Date(`${year + 1}-05-31`),
          isCurrent: true,
        },
      });

      return { institution, user };
    });

    await createSession(result.user.id, result.institution.id, request);

    await recordAuditLog({
      institutionId: result.institution.id,
      actorId: result.user.id,
      actorEmail: result.user.email,
      action: 'INSTITUTION_REGISTERED',
      targetType: 'Institution',
      targetId: result.institution.id,
      metadata: { name: result.institution.name, code: result.institution.code },
      ipAddress: ip,
    });

    return Response.json(
      {
        institution: {
          id: result.institution.id,
          name: result.institution.name,
          slug: result.institution.slug,
          code: result.institution.code,
        },
        user: {
          id: result.user.id,
          email: result.user.email,
          fullName: result.user.fullName,
          role: 'INSTITUTION_ADMIN',
        },
      },
      { status: 201 },
    );
  } catch (err) {
    return jsonError(err);
  }
}
