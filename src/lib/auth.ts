import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import type { UserRole } from '@prisma/client';
import { prisma } from './db';
import { hasPermission, type Permission } from './rbac';
import { AppError } from './utils';
import {
  isDevModeActive,
  verifyDevSessionToken,
  getDevAdminCreds,
  getDevStore,
} from './dev-store';

export const SESSION_COOKIE_NAME = 'inscriva_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export interface AuthContext {
  sessionId: string;
  userId: string;
  email: string;
  fullName: string;
  isSuperAdmin: boolean;
  institutionId: string | null;
  role: UserRole;
  memberships: Array<{
    institutionId: string;
    institutionName: string;
    institutionSlug: string;
    role: UserRole;
  }>;
}

export async function createSession(
  userId: string,
  institutionId: string | null,
  request?: Request,
): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.session.create({
    data: {
      userId,
      tokenHash,
      institutionId,
      expiresAt,
      ipAddress: request?.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
      userAgent: request?.headers.get('user-agent')?.slice(0, 255) || null,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });

  return { rawToken, expiresAt };
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken && !rawToken.startsWith('dev.')) {
    await prisma.session.updateMany({
      where: { tokenHash: hashToken(rawToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getAuthContext(): Promise<AuthContext | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  if (isDevModeActive() && rawToken.startsWith('dev.')) {
    const devSession = verifyDevSessionToken(rawToken);
    if (!devSession) return null;
    const store = getDevStore();
    const creds = getDevAdminCreds();
    return {
      sessionId: 'dev-session',
      userId: 'dev-admin-user',
      email: devSession.email,
      fullName: creds.fullName,
      isSuperAdmin: true,
      institutionId: store.institution.id,
      role: 'PLATFORM_SUPER_ADMIN',
      memberships: [
        {
          institutionId: store.institution.id,
          institutionName: store.institution.name,
          institutionSlug: store.institution.slug,
          role: 'PLATFORM_SUPER_ADMIN',
        },
      ],
    };
  }

  const tokenHash = hashToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          memberships: {
            where: { status: 'ACTIVE', institution: { deletedAt: null } },
            include: {
              institution: { select: { id: true, name: true, slug: true, status: true } },
            },
          },
        },
      },
    },
  });

  if (!session || session.revokedAt || session.expiresAt < new Date()) {
    return null;
  }
  if (!session.user.isActive || session.user.deletedAt) {
    return null;
  }

  const memberships = session.user.memberships.map((m) => ({
    institutionId: m.institutionId,
    institutionName: m.institution.name,
    institutionSlug: m.institution.slug,
    role: m.role,
  }));

  const activeMembership =
    memberships.find((m) => m.institutionId === session.institutionId) || memberships[0] || null;

  const role: UserRole = session.user.isSuperAdmin
    ? 'PLATFORM_SUPER_ADMIN'
    : activeMembership?.role ?? 'READ_ONLY_AUDITOR';

  return {
    sessionId: session.id,
    userId: session.user.id,
    email: session.user.email,
    fullName: session.user.fullName,
    isSuperAdmin: session.user.isSuperAdmin,
    institutionId: session.institutionId ?? activeMembership?.institutionId ?? null,
    role,
    memberships,
  };
}

export async function requireAuth(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) {
    throw new AppError('Authentication required. Please sign in.', 401, 'UNAUTHORIZED');
  }
  return ctx;
}

export async function requireInstitutionContext(
  permission?: Permission,
  targetInstitutionId?: string,
): Promise<AuthContext & { institutionId: string }> {
  const ctx = await requireAuth();
  const institutionId = targetInstitutionId || ctx.institutionId;

  if (!institutionId) {
    throw new AppError('No active institution workspace selected.', 403, 'NO_INSTITUTION');
  }

  // Enforce strict tenant isolation for non-super-admins
  if (!ctx.isSuperAdmin) {
    const membership = ctx.memberships.find((m) => m.institutionId === institutionId);
    if (!membership) {
      throw new AppError('Access denied: you do not belong to this institution.', 403, 'TENANT_FORBIDDEN');
    }
    if (permission && !hasPermission(membership.role, permission)) {
      throw new AppError(`Forbidden: missing permission "${permission}".`, 403, 'FORBIDDEN');
    }
    return { ...ctx, institutionId, role: membership.role };
  }

  return { ...ctx, institutionId };
}

export async function requireSuperAdmin(): Promise<AuthContext> {
  const ctx = await requireAuth();
  if (!ctx.isSuperAdmin) {
    throw new AppError('Platform Super Admin access required.', 403, 'SUPERADMIN_REQUIRED');
  }
  return ctx;
}

/**
 * Lightweight CSRF origin verification for state-changing requests.
 */
export function verifySameOrigin(request: Request): void {
  const method = request.method.toUpperCase();
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return;

  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) return; // Allow non-browser API clients (curl/tests)

  try {
    const originHost = new URL(origin).host;
    if (originHost !== host) {
      throw new AppError('Cross-origin request rejected.', 403, 'CSRF_REJECTED');
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('Invalid request origin.', 403, 'CSRF_REJECTED');
  }
}
