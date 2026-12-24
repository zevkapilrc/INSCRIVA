import crypto from 'node:crypto';

export interface CsvColumnDef<T = Record<string, unknown>> {
  key: string;
  label: string;
  sensitive?: boolean;
  accessor: (row: T) => unknown;
}

/**
 * Neutralize spreadsheet formula injection (OWASP CSV Injection mitigation).
 * Any cell beginning with =, +, -, @, tab, or carriage return is prefixed with a single quote.
 */
export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str: string;
  if (value instanceof Date) {
    str = value.toISOString();
  } else if (typeof value === 'object') {
    str = JSON.stringify(value);
  } else {
    str = String(value);
  }

  // Neutralize formula prefixes (even after leading whitespace)
  if (/^[\s]*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  // RFC 4180 quoting
  if (/[",\r\n]/.test(str)) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateCsv<T>(
  rows: T[],
  columns: CsvColumnDef<T>[],
  options: { includeBom?: boolean } = {},
): string {
  const { includeBom = true } = options;
  const headerLine = columns.map((c) => sanitizeCsvCell(c.label)).join(',');
  const dataLines = rows.map((row) =>
    columns.map((c) => sanitizeCsvCell(c.accessor(row))).join(','),
  );
  const content = [headerLine, ...dataLines].join('\r\n');
  return includeBom ? `\uFEFF${content}` : content;
}

export interface ExportTokenPayload {
  exportJobId: string;
  institutionId: string;
  exp: number;
}

function getExportSecret(): string {
  return process.env.EXPORT_SIGNING_SECRET || process.env.SESSION_SECRET || 'dev-only-export-secret-change-me';
}

export function signExportDownloadToken(exportJobId: string, institutionId: string, ttlSeconds = 900): string {
  const payload: ExportTokenPayload = {
    exportJobId,
    institutionId,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getExportSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyExportDownloadToken(token: string): ExportTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', getExportSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as ExportTokenPayload;
    if (!payload.exportJobId || !payload.institutionId || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export interface ExportableApplicationRow {
  applicationNumber: string;
  status: string;
  admissionCategory: string;
  submittedAt: Date | string;
  specialization?: string | null;
  source?: string | null;
  rejectionReason?: string | null;
  student: {
    fullName: string;
    regNo?: string | null;
    email: string;
    phone: string;
    gender?: string | null;
    dateOfBirth?: Date | string | null;
    percentage?: number | null;
    cgpa?: number | null;
    previousSchool?: string | null;
    boardUniversity?: string | null;
    passingYear?: number | null;
    district?: string | null;
    state?: string | null;
    postalCode?: string | null;
    guardianName?: string | null;
    guardianPhone?: string | null;
  };
  department: { name: string; code: string };
  course: { name: string; code: string };
  academicYear: { name: string; code: string };
}

export const APPLICATION_CSV_COLUMNS: CsvColumnDef<ExportableApplicationRow>[] = [
  { key: 'applicationNumber', label: 'Application ID', accessor: (r) => r.applicationNumber },
  { key: 'regNo', label: 'Register Number', accessor: (r) => r.student.regNo ?? '' },
  { key: 'fullName', label: 'Student Name', accessor: (r) => r.student.fullName },
  { key: 'email', label: 'Email', accessor: (r) => r.student.email },
  { key: 'phone', label: 'Mobile Number', sensitive: true, accessor: (r) => r.student.phone },
  { key: 'gender', label: 'Gender', sensitive: true, accessor: (r) => r.student.gender ?? '' },
  { key: 'dateOfBirth', label: 'Date of Birth', sensitive: true, accessor: (r) => r.student.dateOfBirth ? new Date(r.student.dateOfBirth).toISOString().slice(0, 10) : '' },
  { key: 'department', label: 'Department', accessor: (r) => r.department.code },
  { key: 'course', label: 'Course', accessor: (r) => r.course.name },
  { key: 'academicYear', label: 'Academic Year', accessor: (r) => r.academicYear.code },
  { key: 'admissionCategory', label: 'Category', accessor: (r) => r.admissionCategory },
  { key: 'status', label: 'Status', accessor: (r) => r.status },
  { key: 'cgpa', label: 'CGPA', accessor: (r) => r.student.cgpa ?? '' },
  { key: 'percentage', label: 'Percentage', accessor: (r) => r.student.percentage ?? '' },
  { key: 'previousSchool', label: 'Previous Institution', accessor: (r) => r.student.previousSchool ?? '' },
  { key: 'boardUniversity', label: 'Board / University', accessor: (r) => r.student.boardUniversity ?? '' },
  { key: 'passingYear', label: 'Passing Year', accessor: (r) => r.student.passingYear ?? '' },
  { key: 'district', label: 'District', accessor: (r) => r.student.district ?? '' },
  { key: 'state', label: 'State', accessor: (r) => r.student.state ?? '' },
  { key: 'postalCode', label: 'Postal Code', accessor: (r) => r.student.postalCode ?? '' },
  { key: 'guardianName', label: 'Guardian Name', sensitive: true, accessor: (r) => r.student.guardianName ?? '' },
  { key: 'guardianPhone', label: 'Guardian Phone', sensitive: true, accessor: (r) => r.student.guardianPhone ?? '' },
  { key: 'submittedAt', label: 'Submission Date', accessor: (r) => new Date(r.submittedAt).toISOString().slice(0, 10) },
  { key: 'source', label: 'Source', accessor: (r) => r.source ?? '' },
  { key: 'rejectionReason', label: 'Rejection Reason', accessor: (r) => r.rejectionReason ?? '' },
];

export const DEFAULT_EXPORT_COLUMNS = [
  'applicationNumber',
  'fullName',
  'email',
  'department',
  'course',
  'academicYear',
  'status',
  'cgpa',
  'submittedAt',
];
