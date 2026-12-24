import { prisma } from '@/lib/db';
import { generateOpaqueToken, hashToken, requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { inviteMemberSchema } from '@/lib/validation';
import { recordAuditLog } from '@/lib/audit';
import { sendEmail } from '@/lib/email';
import { AppError, getClientIp, jsonError } from '@/lib/utils';
import { isDevModeActive, getDevStore, addDevAudit } from '@/lib/dev-store';

export async function GET() {
  try {
    const ctx = await requireInstitutionContext('applications:read');
    if (isDevModeActive()) {
      return Response.json({ members: getDevStore().members, invitations: [] });
    }
    const [members, invitations] = await Promise.all([
      prisma.institutionMembership.findMany({
        where: { institutionId: ctx.institutionId },
        orderBy: { createdAt: 'asc' },
        include: {
          user: { select: { id: true, fullName: true, email: true, lastLoginAt: true, isActive: true } },
        },
      }),
      prisma.invitation.findMany({
        where: { institutionId: ctx.institutionId, acceptedAt: null },
        orderBy: { createdAt: 'desc' },
        select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
      }),
    ]);

    return Response.json({ members, invitations });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const ctx = await requireInstitutionContext('users:manage');
    const body = inviteMemberSchema.parse(await request.json());
    if (isDevModeActive()) {
      addDevAudit('USER_INVITED', 'Invitation', null, ctx.email);
      return Response.json({
        invitation: { id: `dev-inv-${Date.now()}`, email: body.email, role: body.role, expiresAt: new Date(Date.now() + 604800000).toISOString() },
        emailStatus: 'SKIPPED',
      }, { status: 201 });
    }

    const existingMember = await prisma.institutionMembership.findFirst({
      where: { institutionId: ctx.institutionId, user: { email: body.email } },
    });
    if (existingMember) {
      throw new AppError('This user is already a member of this institution.', 409, 'ALREADY_MEMBER');
    }

    const rawToken = generateOpaqueToken(24);
    const invitation = await prisma.invitation.create({
      data: {
        institutionId: ctx.institutionId,
        email: body.email,
        role: body.role,
        tokenHash: hashToken(rawToken),
        invitedById: ctx.userId,
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
      },
      select: { id: true, email: true, role: true, expiresAt: true },
    });

    const inviteUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/login?invite=${rawToken}`;
    const emailResult = await sendEmail({
      to: body.email,
      subject: 'Invitation to join INSCRIVA workspace',
      html: `<p>You have been invited as <strong>${body.role}</strong> to an INSCRIVA institution workspace.</p><p><a href="${inviteUrl}">Accept Invitation</a></p>`,
    });

    await recordAuditLog({
      institutionId: ctx.institutionId,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: 'USER_INVITED',
      targetType: 'Invitation',
      targetId: invitation.id,
      metadata: { email: body.email, role: body.role, emailStatus: emailResult.status },
      ipAddress: getClientIp(request),
    });

    return Response.json({ invitation, emailStatus: emailResult.status }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
