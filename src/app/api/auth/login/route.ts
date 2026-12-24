import { cookies } from 'next/headers';
import { prisma } from '@/lib/db';
import { createSession, SESSION_COOKIE_NAME, verifyPassword, verifySameOrigin } from '@/lib/auth';
import { loginSchema } from '@/lib/validation';
import { recordAuditLog } from '@/lib/audit';
import { checkRateLimit } from '@/lib/rate-limit';
import { AppError, getClientIp, jsonError } from '@/lib/utils';
import {
  isDevModeActive,
  verifyDevAdminCredentials,
  signDevSessionToken,
  getDevAdminCreds,
  getDevStore,
  addDevAudit,
} from '@/lib/dev-store';

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const ip = getClientIp(request);
    const rl = checkRateLimit(`login:${ip}`, 15, 60_000);
    if (!rl.allowed) {
      throw new AppError('Too many login attempts. Please wait a minute.', 429, 'RATE_LIMITED');
    }

    const body = loginSchema.parse(await request.json());

    // Local development-only temporary admin login (strictly disabled in production or when PostgreSQL is configured)
    if (isDevModeActive()) {
      if (!verifyDevAdminCredentials(body.email, body.password)) {
        throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
      }
      const store = getDevStore();
      const creds = getDevAdminCreds();
      const token = signDevSessionToken(body.email, store.institution.id);
      const cookieStore = await cookies();
      cookieStore.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        secure: false,
        sameSite: 'lax',
        path: '/',
        expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
      });
      addDevAudit('AUTH_LOGIN_SUCCESS', 'PlatformUser', 'dev-admin-user', body.email);
      return Response.json({
        user: {
          id: 'dev-admin-user',
          email: body.email,
          fullName: creds.fullName,
          isSuperAdmin: true,
          activeInstitutionId: store.institution.id,
          memberships: [
            {
              institutionId: store.institution.id,
              institutionName: store.institution.name,
              institutionSlug: store.institution.slug,
              role: 'PLATFORM_SUPER_ADMIN',
            },
          ],
        },
        devMode: true,
      });
    }

    const user = await prisma.platformUser.findUnique({
      where: { email: body.email },
      include: {
        memberships: {
          where: { status: 'ACTIVE', institution: { deletedAt: null } },
          include: { institution: { select: { id: true, name: true, slug: true, status: true } } },
        },
      },
    });

    if (!user || !user.isActive || user.deletedAt) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const valid = await verifyPassword(body.password, user.passwordHash);
    if (!valid) {
      await recordAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        action: 'AUTH_LOGIN_FAILED',
        targetType: 'PlatformUser',
        targetId: user.id,
        ipAddress: ip,
      });
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const defaultInstitutionId = user.memberships[0]?.institutionId ?? null;
    await createSession(user.id, defaultInstitutionId, request);
    await prisma.platformUser.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await recordAuditLog({
      institutionId: defaultInstitutionId,
      actorId: user.id,
      actorEmail: user.email,
      action: 'AUTH_LOGIN_SUCCESS',
      targetType: 'PlatformUser',
      targetId: user.id,
      ipAddress: ip,
      userAgent: request.headers.get('user-agent'),
    });

    return Response.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        isSuperAdmin: user.isSuperAdmin,
        activeInstitutionId: defaultInstitutionId,
        memberships: user.memberships.map((m) => ({
          institutionId: m.institutionId,
          institutionName: m.institution.name,
          institutionSlug: m.institution.slug,
          role: m.role,
        })),
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
