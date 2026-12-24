import { prisma } from '@/lib/db';
import { requireInstitutionContext } from '@/lib/auth';
import { jsonError } from '@/lib/utils';
import { isDevModeActive, getDevStore, hydrateDevApplication } from '@/lib/dev-store';

export async function GET() {
  try {
    const ctx = await requireInstitutionContext('analytics:read');

    if (isDevModeActive()) {
      const store = getDevStore();
      const byStatus: Record<string, number> = {};
      for (const a of store.applications) {
        byStatus[a.status] = (byStatus[a.status] ?? 0) + 1;
      }
      const totalSanctionedSeats = store.courses.reduce((s, c) => s + c.sanctionedSeats, 0);
      const totalAllocatedSeats = store.courses.reduce((s, c) => s + c.allocatedSeats, 0);
      const cgpas = store.applications.map((a) => a.student.cgpa).filter((x): x is number => typeof x === 'number');
      const avgCgpa = cgpas.length ? cgpas.reduce((s, x) => s + x, 0) / cgpas.length : 0;

      const trendMap = new Map<string, number>();
      for (const a of store.applications) {
        const day = a.submittedAt.slice(0, 10);
        trendMap.set(day, (trendMap.get(day) ?? 0) + 1);
      }

      return Response.json({
        summary: {
          totalApplications: store.applications.length,
          submitted: byStatus.SUBMITTED ?? 0,
          initialScreening: byStatus.INITIAL_SCREENING ?? 0,
          documentVerification: byStatus.DOCUMENT_VERIFICATION ?? 0,
          underReview: byStatus.UNDER_REVIEW ?? 0,
          approved: byStatus.APPROVED ?? 0,
          rejected: byStatus.REJECTED ?? 0,
          waitlisted: byStatus.WAITLISTED ?? 0,
          enrolled: byStatus.ENROLLMENT_CONFIRMED ?? 0,
          withdrawn: byStatus.WITHDRAWN ?? 0,
          totalSanctionedSeats,
          totalAllocatedSeats,
          availableSeats: Math.max(0, totalSanctionedSeats - totalAllocatedSeats),
          pendingDocuments: store.documents.filter((d) => d.verificationStatus === 'PENDING').length,
          averageCgpa: Number(avgCgpa.toFixed(2)),
        },
        byDepartment: store.departments.map((d) => ({
          id: d.id,
          code: d.code,
          name: d.name,
          applications: store.applications.filter((a) => a.departmentId === d.id).length,
          courses: store.courses.filter((c) => c.departmentId === d.id).length,
        })),
        byCourse: store.courses.map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          department: store.departments.find((d) => d.id === c.departmentId)?.code ?? '',
          applications: store.applications.filter((a) => a.courseId === c.id).length,
          sanctionedSeats: c.sanctionedSeats,
          allocatedSeats: c.allocatedSeats,
          availableSeats: Math.max(0, c.sanctionedSeats - c.allocatedSeats),
        })),
        dailyTrend: Array.from(trendMap.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count })),
        recentApplications: store.applications.slice(0, 6).map(hydrateDevApplication),
        recentAudit: store.auditLogs.slice(0, 8),
        upcomingCampaigns: store.campaigns,
      });
    }

    const instId = ctx.institutionId;

    const [
      statusCounts,
      courses,
      departments,
      recentApplications,
      recentAudit,
      pendingDocuments,
      upcomingCampaigns,
      studentStats,
    ] = await Promise.all([
      prisma.application.groupBy({
        by: ['status'],
        where: { institutionId: instId, deletedAt: null },
        _count: { id: true },
      }),
      prisma.course.findMany({
        where: { institutionId: instId, deletedAt: null, isActive: true },
        select: {
          id: true,
          code: true,
          name: true,
          sanctionedSeats: true,
          allocatedSeats: true,
          department: { select: { code: true, name: true } },
          _count: { select: { applications: true } },
        },
      }),
      prisma.department.findMany({
        where: { institutionId: instId, deletedAt: null },
        select: {
          id: true,
          code: true,
          name: true,
          _count: { select: { applications: true, courses: true } },
        },
      }),
      prisma.application.findMany({
        where: { institutionId: instId, deletedAt: null },
        orderBy: { submittedAt: 'desc' },
        take: 6,
        include: {
          student: { select: { fullName: true, email: true, cgpa: true } },
          course: { select: { code: true, name: true } },
          department: { select: { code: true } },
        },
      }),
      prisma.auditLog.findMany({
        where: { institutionId: instId },
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: { id: true, action: true, actorEmail: true, targetType: true, createdAt: true },
      }),
      prisma.studentDocument.count({
        where: { institutionId: instId, verificationStatus: 'PENDING', deletedAt: null },
      }),
      prisma.admissionCampaign.findMany({
        where: {
          institutionId: instId,
          status: 'PUBLISHED',
          deletedAt: null,
          closesAt: { gte: new Date() },
        },
        orderBy: { closesAt: 'asc' },
        take: 4,
        select: { id: true, title: true, closesAt: true, slug: true },
      }),
      prisma.student.aggregate({
        where: { institutionId: instId, deletedAt: null },
        _avg: { cgpa: true },
        _count: { id: true },
      }),
    ]);

    const byStatus: Record<string, number> = {};
    let totalApplications = 0;
    for (const row of statusCounts) {
      byStatus[row.status] = row._count.id;
      totalApplications += row._count.id;
    }

    const totalSanctionedSeats = courses.reduce((sum, c) => sum + c.sanctionedSeats, 0);
    const totalAllocatedSeats = courses.reduce((sum, c) => sum + c.allocatedSeats, 0);

    // 30-day trend from real DB rows
    const since = new Date(Date.now() - 1000 * 60 * 60 * 24 * 30);
    const recentDates = await prisma.application.findMany({
      where: { institutionId: instId, deletedAt: null, submittedAt: { gte: since } },
      select: { submittedAt: true },
    });
    const trendMap = new Map<string, number>();
    for (const row of recentDates) {
      const day = row.submittedAt.toISOString().slice(0, 10);
      trendMap.set(day, (trendMap.get(day) ?? 0) + 1);
    }
    const dailyTrend = Array.from(trendMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }));

    return Response.json({
      summary: {
        totalApplications,
        submitted: byStatus.SUBMITTED ?? 0,
        initialScreening: byStatus.INITIAL_SCREENING ?? 0,
        documentVerification: byStatus.DOCUMENT_VERIFICATION ?? 0,
        underReview: byStatus.UNDER_REVIEW ?? 0,
        approved: byStatus.APPROVED ?? 0,
        rejected: byStatus.REJECTED ?? 0,
        waitlisted: byStatus.WAITLISTED ?? 0,
        enrolled: byStatus.ENROLLMENT_CONFIRMED ?? 0,
        withdrawn: byStatus.WITHDRAWN ?? 0,
        totalSanctionedSeats,
        totalAllocatedSeats,
        availableSeats: Math.max(0, totalSanctionedSeats - totalAllocatedSeats),
        pendingDocuments,
        averageCgpa: Number((studentStats._avg.cgpa ?? 0).toFixed(2)),
      },
      byDepartment: departments.map((d) => ({
        id: d.id,
        code: d.code,
        name: d.name,
        applications: d._count.applications,
        courses: d._count.courses,
      })),
      byCourse: courses.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        department: c.department.code,
        applications: c._count.applications,
        sanctionedSeats: c.sanctionedSeats,
        allocatedSeats: c.allocatedSeats,
        availableSeats: Math.max(0, c.sanctionedSeats - c.allocatedSeats),
      })),
      dailyTrend,
      recentApplications,
      recentAudit,
      upcomingCampaigns,
    });
  } catch (err) {
    return jsonError(err);
  }
}
