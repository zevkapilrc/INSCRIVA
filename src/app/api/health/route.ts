import { prisma, isDatabaseConfigured } from '@/lib/db';

export async function GET() {
  const configured = isDatabaseConfigured();
  let dbStatus: 'connected' | 'unconfigured' | 'error' = configured ? 'error' : 'unconfigured';

  if (configured) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbStatus = 'connected';
    } catch {
      dbStatus = 'error';
    }
  }

  const healthy = dbStatus === 'connected';
  return Response.json(
    {
      status: healthy ? 'ok' : 'degraded',
      service: 'INSCRIVA 2.0',
      database: dbStatus,
      timestamp: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503 },
  );
}
