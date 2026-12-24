import type { Prisma, ApplicationStatus } from '@prisma/client';
import { prisma } from '@/lib/db';
import { requireInstitutionContext, verifySameOrigin } from '@/lib/auth';
import { exportRequestSchema } from '@/lib/validation';
import { APPLICATION_CSV_COLUMNS, generateCsv } from '@/lib/csv';
import { recordAuditLog } from '@/lib/audit';
import { getClientIp, jsonError } from '@/lib/utils';
import { isDevModeActive, getDevStore, hydrateDevApplication, addDevAudit } from '@/lib/dev-store';

export async function GET() {
  try {
    const ctx = await requireInstitutionContext('exports:read');
    if (isDevModeActive()) {
      return Response.json({
        history: getDevStore().exportHistory,
        availableColumns: APPLICATION_CSV_COLUMNS.map((c) => ({
          key: c.key,
          label: c.label,
          sensitive: Boolean(c.sensitive),
        })),
      });
    }
    const history = await prisma.exportHistory.findMany({
      where: { institutionId: ctx.institutionId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        exportedBy: { select: { id: true, fullName: true, email: true } },
      },
    });
    return Response.json({
      history,
      availableColumns: APPLICATION_CSV_COLUMNS.map((c) => ({
        key: c.key,
        label: c.label,
        sensitive: Boolean(c.sensitive),
      })),
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const ctx = await requireInstitutionContext('exports:create');
    const body = exportRequestSchema.parse(await request.json());

    if (isDevModeActive()) {
      const store = getDevStore();
      const f = body.filters;
      let rows = store.applications.map(hydrateDevApplication);
      if (f.status) rows = rows.filter((a) => a.status === f.status);
      if (f.q?.trim()) {
        const ql = f.q.trim().toLowerCase();
        rows = rows.filter((a) => [a.applicationNumber, a.student.fullName, a.student.email].join(' ').toLowerCase().includes(ql));
      }
      const cols = body.columns
        .map((key) => APPLICATION_CSV_COLUMNS.find((c) => c.key === key))
        .filter((c): c is NonNullable<typeof c> => Boolean(c));
      const useCols = cols.length > 0 ? cols : APPLICATION_CSV_COLUMNS.slice(0, 6);
      if (body.previewOnly) {
        return Response.json({
          totalMatching: rows.length,
          columns: useCols.map((c) => ({ key: c.key, label: c.label })),
          previewRows: rows.slice(0, 10).map((r) => Object.fromEntries(useCols.map((c) => [c.key, c.accessor(r)]))),
        });
      }
      const csv = generateCsv(rows, useCols, { includeBom: true });
      const fileName = `inscriva-export-${new Date().toISOString().slice(0, 10)}-${rows.length}rows.csv`;
      store.exportHistory.unshift({
        id: `dev-exp-${Date.now()}`,
        fileName,
        rowCount: rows.length,
        columns: useCols.map((c) => c.key),
        createdAt: new Date().toISOString(),
        exportedBy: { fullName: ctx.fullName, email: ctx.email },
      });
      addDevAudit('CSV_EXPORTED', 'ExportJob', null, ctx.email);
      return new Response(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${fileName}"`,
          'Cache-Control': 'no-store, private',
        },
      });
    }

    const where: Prisma.ApplicationWhereInput = {
      institutionId: ctx.institutionId,
      deletedAt: null,
    };

    const f = body.filters;
    if (f.status) where.status = f.status as ApplicationStatus;
    if (f.departmentId) where.departmentId = f.departmentId;
    if (f.courseId) where.courseId = f.courseId;
    if (f.academicYearId) where.academicYearId = f.academicYearId;
    if (f.ids && f.ids.length > 0) where.id = { in: f.ids };
    if (f.dateFrom || f.dateTo) {
      where.submittedAt = {
        ...(f.dateFrom && { gte: new Date(f.dateFrom) }),
        ...(f.dateTo && { lte: new Date(f.dateTo) }),
      };
    }
    if (f.q?.trim()) {
      const q = f.q.trim();
      where.OR = [
        { applicationNumber: { contains: q, mode: 'insensitive' } },
        { student: { fullName: { contains: q, mode: 'insensitive' } } },
        { student: { email: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const selectedCols = body.columns
      .map((key) => APPLICATION_CSV_COLUMNS.find((c) => c.key === key))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    const colsToUse = selectedCols.length > 0 ? selectedCols : APPLICATION_CSV_COLUMNS.slice(0, 6);

    const rows = await prisma.application.findMany({
      where,
      orderBy: { submittedAt: 'desc' },
      take: body.previewOnly ? 10 : 10000,
      include: {
        student: true,
        department: { select: { name: true, code: true } },
        course: { select: { name: true, code: true } },
        academicYear: { select: { name: true, code: true } },
      },
    });

    if (body.previewOnly) {
      const totalMatching = await prisma.application.count({ where });
      return Response.json({
        totalMatching,
        columns: colsToUse.map((c) => ({ key: c.key, label: c.label })),
        previewRows: rows.map((r) =>
          Object.fromEntries(colsToUse.map((c) => [c.key, c.accessor(r)])),
        ),
      });
    }

    const csv = generateCsv(rows, colsToUse, { includeBom: true });
    const fileName = `inscriva-export-${new Date().toISOString().slice(0, 10)}-${rows.length}rows.csv`;
    const ip = getClientIp(request);

    await prisma.$transaction(async (tx) => {
      const job = await tx.exportJob.create({
        data: {
          institutionId: ctx.institutionId,
          requestedById: ctx.userId,
          status: 'COMPLETED',
          filters: body.filters as Prisma.InputJsonValue,
          selectedFields: colsToUse.map((c) => c.key),
          rowCount: rows.length,
          fileName,
          completedAt: new Date(),
          expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24),
        },
      });

      await tx.exportHistory.create({
        data: {
          institutionId: ctx.institutionId,
          exportJobId: job.id,
          exportedById: ctx.userId,
          fileName,
          rowCount: rows.length,
          filters: body.filters as Prisma.InputJsonValue,
          columns: colsToUse.map((c) => c.key),
          ipAddress: ip,
        },
      });
    });

    await recordAuditLog({
      institutionId: ctx.institutionId,
      actorId: ctx.userId,
      actorEmail: ctx.email,
      action: 'CSV_EXPORTED',
      targetType: 'ExportJob',
      metadata: { fileName, rowCount: rows.length, columns: colsToUse.map((c) => c.key) },
      ipAddress: ip,
    });

    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'no-store, private',
        'X-Export-Row-Count': String(rows.length),
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
