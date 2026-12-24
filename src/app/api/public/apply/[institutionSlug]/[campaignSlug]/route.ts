import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { applicationCreateSchema } from '@/lib/validation';
import { checkRateLimit } from '@/lib/rate-limit';
import { recordAuditLog } from '@/lib/audit';
import { AppError, formatApplicationId, getClientIp, jsonError } from '@/lib/utils';

type Params = { params: Promise<{ institutionSlug: string; campaignSlug: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const { institutionSlug, campaignSlug } = await params;

    const institution = await prisma.institution.findFirst({
      where: { slug: institutionSlug, status: 'ACTIVE', deletedAt: null },
      select: { id: true, name: true, slug: true, logoUrl: true, city: true, state: true, website: true },
    });
    if (!institution) throw new AppError('Institution not found.', 404, 'NOT_FOUND');

    const campaign = await prisma.admissionCampaign.findFirst({
      where: { institutionId: institution.id, slug: campaignSlug, status: 'PUBLISHED', deletedAt: null },
      include: {
        academicYear: { select: { id: true, name: true, code: true } },
        forms: {
          where: { isPublished: true, deletedAt: null },
          take: 1,
          include: {
            versions: {
              orderBy: { version: 'desc' },
              take: 1,
              include: { fields: { orderBy: [{ step: 'asc' }, { sortOrder: 'asc' }] } },
            },
          },
        },
      },
    });
    if (!campaign) throw new AppError('Published admission campaign not found.', 404, 'NOT_FOUND');

    if (campaign.closesAt && new Date(campaign.closesAt) < new Date()) {
      throw new AppError('This admission campaign is closed.', 410, 'CAMPAIGN_CLOSED');
    }

    const [departments, courses] = await Promise.all([
      prisma.department.findMany({
        where: { institutionId: institution.id, isActive: true, deletedAt: null },
        select: { id: true, code: true, name: true },
        orderBy: { name: 'asc' },
      }),
      prisma.course.findMany({
        where: { institutionId: institution.id, isActive: true, isAcceptingApps: true, deletedAt: null },
        select: { id: true, departmentId: true, code: true, name: true, degreeType: true, sanctionedSeats: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    return Response.json({
      institution,
      campaign: {
        id: campaign.id,
        title: campaign.title,
        slug: campaign.slug,
        description: campaign.description,
        closesAt: campaign.closesAt,
        confirmationMessage: campaign.confirmationMessage,
        academicYear: campaign.academicYear,
      },
      form: campaign.forms[0] ?? null,
      departments,
      courses,
    });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(request: Request, { params }: Params) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`public-apply:${ip}`, 10, 60_000 * 5);
    if (!rl.allowed) {
      throw new AppError('Too many submissions. Please wait a few minutes.', 429, 'RATE_LIMITED');
    }

    const { institutionSlug, campaignSlug } = await params;
    const institution = await prisma.institution.findFirst({
      where: { slug: institutionSlug, status: 'ACTIVE', deletedAt: null },
      select: { id: true, name: true },
    });
    if (!institution) throw new AppError('Institution not found.', 404, 'NOT_FOUND');

    const campaign = await prisma.admissionCampaign.findFirst({
      where: { institutionId: institution.id, slug: campaignSlug, status: 'PUBLISHED', deletedAt: null },
      include: {
        forms: { where: { isPublished: true, deletedAt: null }, take: 1 },
      },
    });
    if (!campaign) throw new AppError('Admission campaign is not accepting applications.', 404, 'NOT_FOUND');
    if (campaign.closesAt && new Date(campaign.closesAt) < new Date()) {
      throw new AppError('This admission campaign has closed.', 410, 'CAMPAIGN_CLOSED');
    }

    const raw = await request.json();
    const body = applicationCreateSchema.parse({
      ...raw,
      academicYearId: campaign.academicYearId,
      campaignId: campaign.id,
      formVersionId: raw.formVersionId || campaign.forms[0]?.publishedVersionId || null,
    });

    if (body.idempotencyKey) {
      const existing = await prisma.application.findUnique({
        where: {
          institutionId_idempotencyKey: {
            institutionId: institution.id,
            idempotencyKey: body.idempotencyKey,
          },
        },
        select: { id: true, applicationNumber: true },
      });
      if (existing) {
        return Response.json({
          applicationNumber: existing.applicationNumber,
          message: campaign.confirmationMessage || 'Application received successfully.',
          deduplicated: true,
        });
      }
    }

    const [course, dept] = await Promise.all([
      prisma.course.findFirst({ where: { id: body.courseId, institutionId: institution.id, isActive: true, deletedAt: null } }),
      prisma.department.findFirst({ where: { id: body.departmentId, institutionId: institution.id, isActive: true, deletedAt: null } }),
    ]);
    if (!course || !dept) throw new AppError('Invalid department or course selected.', 400, 'INVALID_PROGRAM');

    const dup = await prisma.application.findFirst({
      where: {
        institutionId: institution.id,
        campaignId: campaign.id,
        courseId: course.id,
        deletedAt: null,
        student: { email: body.email },
      },
      select: { applicationNumber: true },
    });
    if (dup) {
      throw new AppError(`An application (${dup.applicationNumber}) already exists for this email and course.`, 409, 'DUPLICATE_APPLICATION');
    }

    const application = await prisma.$transaction(async (tx) => {
      const settings = await tx.institutionSettings.upsert({
        where: { institutionId: institution.id },
        create: { institutionId: institution.id, applicationIdSeq: 1 },
        update: { applicationIdSeq: { increment: 1 } },
      });

      const applicationNumber = formatApplicationId(settings.applicationIdPrefix, settings.applicationIdSeq);

      const student = await tx.student.create({
        data: {
          institutionId: institution.id,
          regNo: body.regNo || null,
          fullName: body.fullName,
          dateOfBirth: body.dateOfBirth ? new Date(body.dateOfBirth) : null,
          gender: body.gender || null,
          email: body.email,
          phone: body.phone,
          address: body.address || null,
          district: body.district || null,
          state: body.state || null,
          postalCode: body.postalCode || null,
          nationality: body.nationality || null,
          guardianName: body.guardianName || null,
          guardianPhone: body.guardianPhone || null,
          previousSchool: body.previousSchool || null,
          boardUniversity: body.boardUniversity || null,
          qualification: body.qualification || null,
          passingYear: body.passingYear ?? null,
          percentage: body.percentage ?? null,
          cgpa: body.cgpa ?? null,
        },
      });

      const app = await tx.application.create({
        data: {
          institutionId: institution.id,
          applicationNumber,
          studentId: student.id,
          academicYearId: campaign.academicYearId,
          campaignId: campaign.id,
          departmentId: dept.id,
          courseId: course.id,
          formVersionId: body.formVersionId || null,
          admissionCategory: body.admissionCategory || 'GENERAL',
          source: body.source || 'PUBLIC_PORTAL',
          idempotencyKey: body.idempotencyKey || null,
          status: 'SUBMITTED',
          statusHistory: {
            create: {
              institutionId: institution.id,
              toStatus: 'SUBMITTED',
              reason: 'Online application submitted via public portal',
            },
          },
        },
      });

      // Persist dynamic form answers tied to the immutable formVersionId
      if (body.formVersionId && body.responses && typeof body.responses === 'object') {
        const fields = await tx.admissionFormField.findMany({
          where: { formVersionId: body.formVersionId },
        });
        for (const field of fields) {
          if (field.fieldKey in body.responses) {
            await tx.applicationResponse.create({
              data: {
                applicationId: app.id,
                fieldId: field.id,
                fieldKey: field.fieldKey,
                fieldLabel: field.label,
                valueJson: body.responses[field.fieldKey] as Prisma.InputJsonValue,
              },
            });
          }
        }
      }

      if (body.consentAccepted) {
        await tx.studentConsent.create({
          data: {
            institutionId: institution.id,
            studentId: student.id,
            applicationId: app.id,
            purpose: 'ADMISSION_PROCESSING',
            consentText: 'I consent to the processing of my personal data for admission evaluation under DPDP.',
            granted: true,
            ipAddress: ip,
            userAgent: request.headers.get('user-agent')?.slice(0, 255) || null,
          },
        });
      }

      return app;
    });

    await recordAuditLog({
      institutionId: institution.id,
      action: 'PUBLIC_APPLICATION_SUBMITTED',
      targetType: 'Application',
      targetId: application.id,
      metadata: { applicationNumber: application.applicationNumber, campaignSlug },
      ipAddress: ip,
    });

    return Response.json(
      {
        applicationNumber: application.applicationNumber,
        message: campaign.confirmationMessage || 'Thank you! Your application has been submitted successfully.',
      },
      { status: 201 },
    );
  } catch (err) {
    return jsonError(err);
  }
}
