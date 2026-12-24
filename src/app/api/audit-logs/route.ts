import { prisma } from '@/lib/db';
import { requireInstitutionContext } from '@/lib/auth';
import { jsonError } from '@/lib/utils';
import { isDevModeActive, getDevStore } from '@/lib/dev-store';

export async function GET(request: Request) {
  try {
    const ctx = await requireInstitutionContext('audit:read');
    if (isDevModeActive()) {
      const items = getDevStore().auditLogs;
      return Response.json({ items, pagination: { page: 1, pageSize: items.length, total: items.length, totalPages: 1 } });
    }
    const url = new URL(request.url);
    const action = url.searchParams.get('action') || '';
    const page = Math.max(1, Number(url.searchParams.get('page') || 1));
    const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize') || 30)));

    const where = {
      institutionId: ctx.institutionId,
      ...(action && { action: { contains: action, mode: 'insensitive' as const } }),
    };

    const [total, items] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return Response.json({
      items,
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    });
  } catch (err) {
    return jsonError(err);
  }
}
