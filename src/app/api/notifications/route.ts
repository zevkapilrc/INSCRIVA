import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { jsonError } from '@/lib/utils';
import { isDevModeActive, getDevStore } from '@/lib/dev-store';

export async function GET() {
  try {
    const ctx = await requireInstitutionContext('applications:read');
    if (isDevModeActive()) {
      const items = getDevStore().notifications;
      return Response.json({ items, unreadCount: items.filter((n) => !n.isRead).length });
    }
    const items = await prisma.notification.findMany({
      where: {
        institutionId: ctx.institutionId,
        OR: [{ userId: ctx.userId }, { userId: null }],
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const unreadCount = items.filter((n) => !n.isRead).length;
    return Response.json({ items, unreadCount });
  } catch (err) {
    return jsonError(err);
  }
}

const patchSchema = z.object({
  id: z.string().optional(),
  markAllRead: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  try {
    verifySameOrigin(request);
    const ctx = await requireInstitutionContext('applications:read');
    const body = patchSchema.parse(await request.json());

    if (isDevModeActive()) {
      const items = getDevStore().notifications;
      for (const n of items) {
        if (body.markAllRead || n.id === body.id) n.isRead = true;
      }
      return Response.json({ ok: true });
    }

    if (body.markAllRead) {
      await prisma.notification.updateMany({
        where: {
          institutionId: ctx.institutionId,
          isRead: false,
          OR: [{ userId: ctx.userId }, { userId: null }],
        },
        data: { isRead: true, readAt: new Date() },
      });
    } else if (body.id) {
      await prisma.notification.updateMany({
        where: { id: body.id, institutionId: ctx.institutionId },
        data: { isRead: true, readAt: new Date() },
      });
    }

    return Response.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
