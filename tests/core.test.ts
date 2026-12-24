import { describe, expect, it } from 'vitest';
import { hasPermission, canTransitionStatus } from '@/lib/rbac';
import { validateTransition } from '@/lib/workflow';
import {
  sanitizeCsvCell,
  generateCsv,
  signExportDownloadToken,
  verifyExportDownloadToken,
  APPLICATION_CSV_COLUMNS,
  type ExportableApplicationRow,
} from '@/lib/csv';
import { detectMimeFromBuffer } from '@/lib/storage';
import { formatApplicationId, slugify } from '@/lib/utils';
import { computeSchemaHash } from '@/lib/hash';
import { applicationCreateSchema, registerInstitutionSchema } from '@/lib/validation';
import { checkRateLimit } from '@/lib/rate-limit';

describe('RBAC & Multi-Tenant Permissions', () => {
  it('allows Institution Admin to manage users, forms, courses, and exports', () => {
    expect(hasPermission('INSTITUTION_ADMIN', 'users:manage')).toBe(true);
    expect(hasPermission('INSTITUTION_ADMIN', 'forms:manage')).toBe(true);
    expect(hasPermission('INSTITUTION_ADMIN', 'courses:manage')).toBe(true);
    expect(hasPermission('INSTITUTION_ADMIN', 'exports:create')).toBe(true);
    expect(hasPermission('INSTITUTION_ADMIN', 'platform:manage')).toBe(false);
  });

  it('prevents Read-Only Auditor from mutating data or exporting', () => {
    expect(hasPermission('READ_ONLY_AUDITOR', 'applications:read')).toBe(true);
    expect(hasPermission('READ_ONLY_AUDITOR', 'audit:read')).toBe(true);
    expect(hasPermission('READ_ONLY_AUDITOR', 'applications:update')).toBe(false);
    expect(hasPermission('READ_ONLY_AUDITOR', 'applications:approve')).toBe(false);
    expect(hasPermission('READ_ONLY_AUDITOR', 'exports:create')).toBe(false);
  });

  it('restricts Document Verification Officer to document verification tasks', () => {
    expect(hasPermission('DOCUMENT_VERIFICATION_OFFICER', 'documents:verify')).toBe(true);
    expect(hasPermission('DOCUMENT_VERIFICATION_OFFICER', 'applications:approve')).toBe(false);
    expect(hasPermission('DOCUMENT_VERIFICATION_OFFICER', 'applications:reject')).toBe(false);
  });

  it('blocks unauthorized workflow status approvals', () => {
    expect(canTransitionStatus('APPLICATION_REVIEWER', 'APPROVED')).toBe(false);
    expect(canTransitionStatus('APPLICATION_REVIEWER', 'REJECTED')).toBe(false);
    expect(canTransitionStatus('ADMISSION_OFFICER', 'APPROVED')).toBe(true);
    expect(canTransitionStatus('INSTITUTION_ADMIN', 'ENROLLMENT_CONFIRMED')).toBe(true);
  });
});

describe('Application Workflow Engine', () => {
  it('allows valid transition from SUBMITTED to INITIAL_SCREENING', () => {
    const res = validateTransition('SUBMITTED', 'INITIAL_SCREENING', 'ADMISSION_OFFICER');
    expect(res.allowed).toBe(true);
    expect(res.allocatesSeat).toBe(false);
  });

  it('rejects skipping directly from SUBMITTED to ENROLLMENT_CONFIRMED', () => {
    const res = validateTransition('SUBMITTED', 'ENROLLMENT_CONFIRMED', 'INSTITUTION_ADMIN');
    expect(res.allowed).toBe(false);
  });

  it('requires a reason when rejecting or withdrawing', () => {
    const shortReason = validateTransition('UNDER_REVIEW', 'REJECTED', 'INSTITUTION_ADMIN', 'no');
    expect(shortReason.allowed).toBe(false);
    const valid = validateTransition('UNDER_REVIEW', 'REJECTED', 'INSTITUTION_ADMIN', 'Incomplete eligibility criteria');
    expect(valid.allowed).toBe(true);
  });

  it('marks seat allocation on ENROLLMENT_CONFIRMED and release on WITHDRAWN', () => {
    const alloc = validateTransition('APPROVED', 'ENROLLMENT_CONFIRMED', 'INSTITUTION_ADMIN');
    expect(alloc.allowed).toBe(true);
    expect(alloc.allocatesSeat).toBe(true);

    const release = validateTransition('ENROLLMENT_CONFIRMED', 'WITHDRAWN', 'INSTITUTION_ADMIN', 'Student withdrew offer');
    expect(release.allowed).toBe(true);
    expect(release.releasesSeat).toBe(true);
  });
});

describe('CSV Export Studio & Injection Protection', () => {
  it('neutralizes spreadsheet formula injection prefixes', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`);
    expect(sanitizeCsvCell('+1+1')).toBe("'+1+1");
    expect(sanitizeCsvCell('-50')).toBe("'-50");
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
  });

  it('escapes commas, quotes, and newlines with RFC 4180 compliance and UTF-8 BOM', () => {
    const row: ExportableApplicationRow = {
      applicationNumber: 'INS-2026-00001',
      status: 'APPROVED',
      admissionCategory: 'GENERAL',
      submittedAt: new Date('2026-06-15T10:00:00Z'),
      student: {
        fullName: 'Asha, "K"',
        email: 'asha@example.edu',
        phone: '9876543210',
        cgpa: 9.2,
      },
      department: { code: 'CSE', name: 'Computer Science' },
      course: { code: 'BE-CSE', name: 'B.E. Computer Science' },
      academicYear: { code: 'AY2026-27', name: '2026–2027' },
    };

    const cols = APPLICATION_CSV_COLUMNS.filter((c) =>
      ['applicationNumber', 'fullName', 'department', 'cgpa'].includes(c.key),
    );
    const csv = generateCsv([row], cols, { includeBom: true });
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Asha, ""K"""');
    expect(csv).toContain('INS-2026-00001');
  });

  it('signs and verifies short-lived export download tokens', () => {
    const token = signExportDownloadToken('job_123', 'inst_abc', 60);
    const verified = verifyExportDownloadToken(token);
    expect(verified?.exportJobId).toBe('job_123');
    expect(verified?.institutionId).toBe('inst_abc');

    const tampered = token.slice(0, -1) + (token.endsWith('a') ? 'b' : 'a');
    expect(verifyExportDownloadToken(tampered)).toBeNull();
  });
});

describe('File Upload Content Detection', () => {
  it('detects PDF, PNG, and JPEG magic bytes and rejects fake extensions', () => {
    expect(detectMimeFromBuffer(Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]))?.mime).toBe('application/pdf');
    expect(detectMimeFromBuffer(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d]))?.mime).toBe('image/png');
    expect(detectMimeFromBuffer(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))?.mime).toBe('image/jpeg');
    expect(detectMimeFromBuffer(Buffer.from('<script>alert(1)</script>'))).toBeNull();
  });
});

describe('Validation, Utilities & Rate Limiting', () => {
  it('formats unique application IDs and slugs deterministically', () => {
    expect(formatApplicationId('sxit', 42, 2026)).toBe('SXIT-2026-00042');
    expect(slugify('St. Xavier Institute of Technology!')).toBe('st-xavier-institute-of-technology');
    expect(computeSchemaHash([{ fieldKey: 'sop' }])).toHaveLength(16);
  });

  it('validates student application and institution registration payloads', () => {
    const bad = applicationCreateSchema.safeParse({ fullName: 'A', email: 'bad' });
    expect(bad.success).toBe(false);

    const goodInst = registerInstitutionSchema.safeParse({
      institutionName: 'Demo College of Engineering',
      institutionCode: 'DCE01',
      institutionEmail: 'info@dce.edu',
      adminName: 'Admin User',
      adminEmail: 'admin@dce.edu',
      adminPassword: 'SecurePassword123',
    });
    expect(goodInst.success).toBe(true);
  });

  it('enforces sliding-window rate limits', () => {
    const key = `test-${Date.now()}`;
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(false);
  });
});
