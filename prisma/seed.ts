import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { DEFAULT_WORKFLOW_STAGES, DEFAULT_TRANSITIONS } from '../src/lib/workflow';
import { computeSchemaHash } from '../src/lib/hash';

const prisma = new PrismaClient();

async function main() {
  const superEmail = (process.env.SEED_SUPERADMIN_EMAIL || 'superadmin@inscriva.edu').toLowerCase();
  const superPassword = process.env.SEED_SUPERADMIN_PASSWORD || 'ChangeMeNow!2026';
  const passwordHash = await bcrypt.hash(superPassword, 12);

  const superAdmin = await prisma.platformUser.upsert({
    where: { email: superEmail },
    update: {},
    create: {
      email: superEmail,
      passwordHash,
      fullName: 'INSCRIVA Platform Administrator',
      isSuperAdmin: true,
      isActive: true,
    },
  });

  const institution = await prisma.institution.upsert({
    where: { slug: 'demo-institute' },
    update: {},
    create: {
      slug: 'demo-institute',
      code: 'INS-DEMO',
      name: 'INSCRIVA Demo Institute of Technology',
      status: 'ACTIVE',
      email: 'admissions@demo-institute.edu',
      city: 'Chennai',
      state: 'Tamil Nadu',
      country: 'India',
      settings: {
        create: {
          applicationIdPrefix: 'INS',
          timeZone: 'Asia/Kolkata',
          dateFormat: 'DD/MM/YYYY',
          requireGender: false,
          requireNationality: true,
        },
      },
    },
  });

  await prisma.institutionMembership.upsert({
    where: {
      institutionId_userId: { institutionId: institution.id, userId: superAdmin.id },
    },
    update: {},
    create: {
      institutionId: institution.id,
      userId: superAdmin.id,
      role: 'PLATFORM_SUPER_ADMIN',
      status: 'ACTIVE',
    },
  });

  // Seed default workflow stages & transitions
  const stageMap = new Map<string, string>();
  for (const s of DEFAULT_WORKFLOW_STAGES) {
    const stage = await prisma.workflowStage.upsert({
      where: { institutionId_statusKey: { institutionId: institution.id, statusKey: s.statusKey } },
      update: {},
      create: {
        institutionId: institution.id,
        statusKey: s.statusKey,
        label: s.label,
        description: s.description,
        sortOrder: s.sortOrder,
        isTerminal: s.isTerminal,
        slaHours: s.slaHours,
        allowedRoles: s.allowedRoles,
      },
    });
    stageMap.set(s.statusKey, stage.id);
  }

  for (const [fromKey, targets] of Object.entries(DEFAULT_TRANSITIONS)) {
    const fromId = stageMap.get(fromKey);
    if (!fromId) continue;
    for (const toKey of targets) {
      const toId = stageMap.get(toKey);
      if (!toId) continue;
      await prisma.workflowTransition.upsert({
        where: { fromStageId_toStageId: { fromStageId: fromId, toStageId: toId } },
        update: {},
        create: {
          institutionId: institution.id,
          fromStageId: fromId,
          toStageId: toId,
          requiresReason: toKey === 'REJECTED' || toKey === 'WITHDRAWN',
          allocatesSeat: toKey === 'ENROLLMENT_CONFIRMED',
          releasesSeat: fromKey === 'ENROLLMENT_CONFIRMED' && toKey === 'WITHDRAWN',
          allowedRoles: ['INSTITUTION_ADMIN', 'ADMISSION_OFFICER'],
        },
      });
    }
  }

  // Academic year
  const ay = await prisma.academicYear.upsert({
    where: { institutionId_code: { institutionId: institution.id, code: 'AY2026-27' } },
    update: {},
    create: {
      institutionId: institution.id,
      name: '2026–2027',
      code: 'AY2026-27',
      startDate: new Date('2026-06-01'),
      endDate: new Date('2027-05-31'),
      isCurrent: true,
    },
  });

  // Preserve original INSCRIVA departments
  const deptDefs = [
    ['AI&DS', 'Artificial Intelligence & Data Science', 120],
    ['CSE', 'Computer Science & Engineering', 180],
    ['IT', 'Information Technology', 120],
    ['ECE', 'Electronics & Communication Engineering', 120],
    ['EEE', 'Electrical & Electronics Engineering', 60],
    ['MECH', 'Mechanical Engineering', 60],
  ] as const;

  for (const [code, name, seats] of deptDefs) {
    const dept = await prisma.department.upsert({
      where: { institutionId_code: { institutionId: institution.id, code } },
      update: {},
      create: { institutionId: institution.id, code, name, isActive: true },
    });

    await prisma.course.upsert({
      where: { institutionId_code: { institutionId: institution.id, code: `BE-${code}` } },
      update: {},
      create: {
        institutionId: institution.id,
        departmentId: dept.id,
        academicYearId: ay.id,
        code: `BE-${code}`,
        name: `B.E. ${name}`,
        degreeType: 'UG',
        durationYears: 4,
        sanctionedSeats: seats,
        isAcceptingApps: true,
      },
    });
  }

  // Published admission campaign
  const campaign = await prisma.admissionCampaign.upsert({
    where: { institutionId_slug: { institutionId: institution.id, slug: 'ug-admissions-2026' } },
    update: {},
    create: {
      institutionId: institution.id,
      academicYearId: ay.id,
      slug: 'ug-admissions-2026',
      title: 'UG Admissions 2026–27',
      description: 'Submit your undergraduate engineering application online.',
      status: 'PUBLISHED',
      opensAt: new Date('2026-04-01'),
      closesAt: new Date('2027-03-31'),
    },
  });

  // Default admission form + version 1
  const existingForm = await prisma.admissionForm.findUnique({
    where: { institutionId_slug: { institutionId: institution.id, slug: 'ug-admissions-2026' } },
  });

  if (!existingForm) {
    const fields = [
      { fieldKey: 'sop', label: 'Why do you want to join this program?', type: 'LONG_TEXT' as const, step: 2, section: 'Statement', sortOrder: 1, required: false },
      { fieldKey: 'hostelRequired', label: 'Do you require hostel accommodation?', type: 'YES_NO' as const, step: 2, section: 'Preferences', sortOrder: 2, required: false },
      { fieldKey: 'scholarshipInterest', label: 'Apply for merit scholarship consideration', type: 'CHECKBOX' as const, step: 2, section: 'Preferences', sortOrder: 3, required: false },
    ];
    const form = await prisma.admissionForm.create({
      data: {
        institutionId: institution.id,
        campaignId: campaign.id,
        title: 'UG Admission Application Form',
        slug: 'ug-admissions-2026',
        description: 'Official admission form for 2026–27 undergraduate programs.',
        isPublished: true,
        confirmationMessage: 'Thank you for applying! Your unique Application ID has been generated.',
      },
    });
    const version = await prisma.admissionFormVersion.create({
      data: {
        formId: form.id,
        version: 1,
        title: form.title,
        description: form.description,
        isPublished: true,
        publishedAt: new Date(),
        schemaHash: computeSchemaHash(fields),
        fields: { create: fields },
      },
    });
    await prisma.admissionForm.update({
      where: { id: form.id },
      data: { publishedVersionId: version.id },
    });
  }

  console.log('INSCRIVA 2.0 seed completed:', { superAdmin: superEmail, institution: institution.slug });
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
