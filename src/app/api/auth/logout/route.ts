import { destroySession, getAuthContext, verifySameOrigin } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';
import { getClientIp, jsonError } from '@/lib/utils';
import { isDevModeActive, addDevAudit } from '@/lib/dev-store';

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const ctx = await getAuthContext();
    await destroySession();

    if (ctx) {
      if (isDevModeActive() && ctx.sessionId === 'dev-session') {
        addDevAudit('AUTH_LOGOUT', 'PlatformUser', ctx.userId, ctx.email);
      } else {
        await recordAuditLog({
          institutionId: ctx.institutionId,
          actorId: ctx.userId,
          actorEmail: ctx.email,
          action: 'AUTH_LOGOUT',
          targetType: 'PlatformUser',
          targetId: ctx.userId,
          ipAddress: getClientIp(request),
        });
      }
    }

    return Response.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
