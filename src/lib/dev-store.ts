import crypto from 'node:crypto';
import type { ApplicationStatus, UserRole } from '@prisma/client';
import { isDatabaseConfigured } from './db';
import { formatApplicationId, slugify } from './utils';

export function isDevModeActive(): boolean {
  return process.env.NODE_ENV !== 'production' && !isDatabaseConfigured();
}

export function getDevAdminCreds() {
  const email = (process.env.DEV_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.DEV_ADMIN_PASSWORD || '';
  const fullName = process.env.DEV_ADMIN_NAME || 'Dev Admin';
  return { email, password, fullName };
}

export function verifyDevAdminCredentials(email: string, password: string): boolean {
  if (!isDevModeActive()) return false;
  const creds = getDevAdminCreds();
  if (!creds.email || !creds.password) return false;
  if (email.trim().toLowerCase() !== creds.email) return false;
  const a = Buffer.from(password);
  const b = Buffer.from(creds.password);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const DEV_COOKIE_PREFIX = 'dev.';

function getDevSecret(): string {
  return process.env.SESSION_SECRET || 'dev-only-inscriva-local-secret';
}

export function signDevSessionToken(email: string, institutionId: string): string {
  const payload = {
    mode: 'dev',
    email,
    institutionId,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getDevSecret()).update(encoded).digest('base64url');
  return `${DEV_COOKIE_PREFIX}${encoded}.${sig}`;
}

export function verifyDevSessionToken(token: string): { email: string; institutionId: string } | null {
  if (!isDevModeActive() || !token.startsWith(DEV_COOKIE_PREFIX)) return null;
  const rest = token.slice(DEV_COOKIE_PREFIX.length);
  const parts = rest.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', getDevSecret()).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      mode?: string;
      email?: string;
      institutionId?: string;
      exp?: number;
    };
    if (payload.mode !== 'dev' || !payload.email || !payload.institutionId) return null;
    if ((payload.exp ?? 0) < Math.floor(Date.now() / 1000)) return null;
    return { email: payload.email, institutionId: payload.institutionId };
  } catch {
    return null;
  }
}

export interface DevDepartment {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

export interface DevCourse {
  id: string;
  departmentId: string;
  code: string;
  name: string;
  degreeType: string;
  durationYears: number;
  sanctionedSeats: number;
  allocatedSeats: number;
  isActive: boolean;
}

export interface DevAcademicYear {
  id: string;
  name: string;
  code: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export interface DevApplication {
  id: string;
  applicationNumber: string;
  status: ApplicationStatus;
  admissionCategory: string;
  submittedAt: string;
  departmentId: string;
  courseId: string;
  academicYearId: string;
  rejectionReason: string | null;
  student: {
    id: string;
    regNo: string | null;
    fullName: string;
    email: string;
    phone: string;
    gender: string | null;
    cgpa: number | null;
    percentage: number | null;
    previousSchool: string | null;
    passingYear: number | null;
    district: string | null;
    state: string | null;
    dateOfBirth: string | null;
    boardUniversity: string | null;
    postalCode: string | null;
    guardianName: string | null;
    guardianPhone: string | null;
  };
  remarks: Array<{
    id: string;
    content: string;
    createdAt: string;
    author: { id: string; fullName: string; email: string };
  }>;
  statusHistory: Array<{
    id: string;
    fromStatus: ApplicationStatus | null;
    toStatus: ApplicationStatus;
    reason: string | null;
    createdAt: string;
    actor: { id: string; fullName: string; email: string } | null;
  }>;
}

export interface DevForm {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  isPublished: boolean;
  versions: Array<{
    id: string;
    version: number;
    fields: Array<{
      fieldKey: string;
      label: string;
      type: string;
      step: number;
      section: string;
      sortOrder: number;
      required: boolean;
      options?: string[];
    }>;
    _count: { applications: number };
  }>;
}

export interface DevStore {
  seq: number;
  institution: {
    id: string;
    name: string;
    slug: string;
    code: string;
    email: string;
    phone: string;
    city: string;
    state: string;
    status: string;
    settings: {
      applicationIdPrefix: string;
      timeZone: string;
      dateFormat: string;
      confirmationMessage: string;
    };
  };
  academicYears: DevAcademicYear[];
  departments: DevDepartment[];
  courses: DevCourse[];
  applications: DevApplication[];
  forms: DevForm[];
  documents: Array<{
    id: string;
    documentType: string;
    originalName: string;
    sizeBytes: number;
    mimeType: string;
    verificationStatus: string;
    uploadedAt: string;
    student: { fullName: string; email: string };
    application: { applicationNumber: string } | null;
  }>;
  exportHistory: Array<{
    id: string;
    fileName: string;
    rowCount: number;
    columns: string[];
    createdAt: string;
    exportedBy: { fullName: string; email: string };
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    actorEmail: string | null;
    targetType: string;
    targetId: string | null;
    ipAddress: string | null;
    createdAt: string;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    message: string;
    isRead: boolean;
    createdAt: string;
  }>;
  members: Array<{
    id: string;
    role: UserRole;
    user: { id: string; fullName: string; email: string };
  }>;
  campaigns: Array<{
    id: string;
    title: string;
    slug: string;
    closesAt: string;
    status: string;
    academicYearId: string;
  }>;
}

function createSeedStore(): DevStore {
  const { email, fullName } = getDevAdminCreds();
  const instId = 'dev-inst-inscriva';
  const ayId = 'dev-ay-2026';

  const departments: DevDepartment[] = [
    { id: 'dept-aids', code: 'AI&DS', name: 'Artificial Intelligence & Data Science', description: null, isActive: true },
    { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering', description: null, isActive: true },
    { id: 'dept-it', code: 'IT', name: 'Information Technology', description: null, isActive: true },
    { id: 'dept-ece', code: 'ECE', name: 'Electronics & Communication Engineering', description: null, isActive: true },
    { id: 'dept-eee', code: 'EEE', name: 'Electrical & Electronics Engineering', description: null, isActive: true },
    { id: 'dept-mech', code: 'MECH', name: 'Mechanical Engineering', description: null, isActive: true },
  ];

  const courses: DevCourse[] = [
    { id: 'course-aids', departmentId: 'dept-aids', code: 'BE-AIDS', name: 'B.E. Artificial Intelligence & Data Science', degreeType: 'UG', durationYears: 4, sanctionedSeats: 120, allocatedSeats: 1, isActive: true },
    { id: 'course-cse', departmentId: 'dept-cse', code: 'BE-CSE', name: 'B.E. Computer Science & Engineering', degreeType: 'UG', durationYears: 4, sanctionedSeats: 180, allocatedSeats: 1, isActive: true },
    { id: 'course-it', departmentId: 'dept-it', code: 'BE-IT', name: 'B.E. Information Technology', degreeType: 'UG', durationYears: 4, sanctionedSeats: 120, allocatedSeats: 0, isActive: true },
    { id: 'course-ece', departmentId: 'dept-ece', code: 'BE-ECE', name: 'B.E. Electronics & Communication', degreeType: 'UG', durationYears: 4, sanctionedSeats: 120, allocatedSeats: 0, isActive: true },
    { id: 'course-eee', departmentId: 'dept-eee', code: 'BE-EEE', name: 'B.E. Electrical & Electronics', degreeType: 'UG', durationYears: 4, sanctionedSeats: 60, allocatedSeats: 0, isActive: true },
    { id: 'course-mech', departmentId: 'dept-mech', code: 'BE-MECH', name: 'B.E. Mechanical Engineering', degreeType: 'UG', durationYears: 4, sanctionedSeats: 60, allocatedSeats: 0, isActive: true },
  ];

  const now = Date.now();
  const day = 86_400_000;

  return {
    seq: 4,
    institution: {
      id: instId,
      name: 'INSCRIVA Demo Institute of Technology',
      slug: 'demo-institute',
      code: 'INS-DEMO',
      email: email || 'admissions@demo-institute.edu',
      phone: '+91 44 2500 1000',
      city: 'Chennai',
      state: 'Tamil Nadu',
      status: 'ACTIVE',
      settings: {
        applicationIdPrefix: 'INS',
        timeZone: 'Asia/Kolkata',
        dateFormat: 'DD/MM/YYYY',
        confirmationMessage: 'Thank you! Your application has been received successfully.',
      },
    },
    academicYears: [
      {
        id: ayId,
        name: '2026–2027',
        code: 'AY2026-27',
        startDate: '2026-06-01',
        endDate: '2027-05-31',
        isCurrent: true,
      },
    ],
    departments,
    courses,
    applications: [
      {
        id: 'dev-app-1',
        applicationNumber: 'INS-2026-00001',
        status: 'ENROLLMENT_CONFIRMED',
        admissionCategory: 'GENERAL',
        submittedAt: new Date(now - 6 * day).toISOString(),
        departmentId: 'dept-cse',
        courseId: 'course-cse',
        academicYearId: ayId,
        rejectionReason: null,
        student: {
          id: 'stu-1', regNo: '26CS001', fullName: 'Aarav Sundaram', email: 'aarav.s@example.edu', phone: '9840112233',
          gender: 'Male', cgpa: 9.4, percentage: 94.2, previousSchool: 'National Public School', passingYear: 2026,
          district: 'Chennai', state: 'Tamil Nadu', dateOfBirth: '2008-03-12', boardUniversity: 'CBSE', postalCode: '600001',
          guardianName: 'Sundaram R', guardianPhone: '9840112200',
        },
        remarks: [],
        statusHistory: [{ id: 'h1', fromStatus: null, toStatus: 'ENROLLMENT_CONFIRMED', reason: 'Demo sample record', createdAt: new Date(now - 6 * day).toISOString(), actor: null }],
      },
      {
        id: 'dev-app-2',
        applicationNumber: 'INS-2026-00002',
        status: 'APPROVED',
        admissionCategory: 'OBC',
        submittedAt: new Date(now - 4 * day).toISOString(),
        departmentId: 'dept-aids',
        courseId: 'course-aids',
        academicYearId: ayId,
        rejectionReason: null,
        student: {
          id: 'stu-2', regNo: '26AD002', fullName: 'Priya Dharshini', email: 'priya.d@example.edu', phone: '9876501234',
          gender: 'Female', cgpa: 9.1, percentage: 91.5, previousSchool: 'PSBB Senior Secondary', passingYear: 2026,
          district: 'Coimbatore', state: 'Tamil Nadu', dateOfBirth: '2008-07-19', boardUniversity: 'State Board', postalCode: '641001',
          guardianName: 'Karthik N', guardianPhone: '9876501200',
        },
        remarks: [],
        statusHistory: [{ id: 'h2', fromStatus: null, toStatus: 'APPROVED', reason: 'Approved after review', createdAt: new Date(now - 4 * day).toISOString(), actor: null }],
      },
      {
        id: 'dev-app-3',
        applicationNumber: 'INS-2026-00003',
        status: 'DOCUMENT_VERIFICATION',
        admissionCategory: 'GENERAL',
        submittedAt: new Date(now - 2 * day).toISOString(),
        departmentId: 'dept-it',
        courseId: 'course-it',
        academicYearId: ayId,
        rejectionReason: null,
        student: {
          id: 'stu-3', regNo: '26IT003', fullName: 'Rohan Karthikeyan', email: 'rohan.k@example.edu', phone: '9789012345',
          gender: 'Male', cgpa: 8.6, percentage: 86.0, previousSchool: 'Kendriya Vidyalaya', passingYear: 2026,
          district: 'Madurai', state: 'Tamil Nadu', dateOfBirth: '2008-01-25', boardUniversity: 'CBSE', postalCode: '625001',
          guardianName: 'Karthikeyan S', guardianPhone: '9789012300',
        },
        remarks: [],
        statusHistory: [{ id: 'h3', fromStatus: null, toStatus: 'DOCUMENT_VERIFICATION', reason: 'Awaiting 12th marksheet verification', createdAt: new Date(now - 2 * day).toISOString(), actor: null }],
      },
      {
        id: 'dev-app-4',
        applicationNumber: 'INS-2026-00004',
        status: 'SUBMITTED',
        admissionCategory: 'GENERAL',
        submittedAt: new Date(now - 1 * day).toISOString(),
        departmentId: 'dept-ece',
        courseId: 'course-ece',
        academicYearId: ayId,
        rejectionReason: null,
        student: {
          id: 'stu-4', regNo: null, fullName: 'Ananya Krishnan', email: 'ananya.k@example.edu', phone: '9600123456',
          gender: 'Female', cgpa: 8.9, percentage: 89.4, previousSchool: 'Vidya Mandir', passingYear: 2026,
          district: 'Trichy', state: 'Tamil Nadu', dateOfBirth: '2008-09-05', boardUniversity: 'ICSE', postalCode: '620001',
          guardianName: 'Krishnan M', guardianPhone: '9600123400',
        },
        remarks: [],
        statusHistory: [{ id: 'h4', fromStatus: null, toStatus: 'SUBMITTED', reason: 'Submitted online', createdAt: new Date(now - 1 * day).toISOString(), actor: null }],
      },
    ],
    forms: [
      {
        id: 'dev-form-1',
        title: 'UG Admission Application Form 2026–27',
        slug: 'ug-admissions-2026',
        description: 'Official undergraduate admission form.',
        isPublished: true,
        versions: [
          {
            id: 'dev-form-v1',
            version: 1,
            fields: [
              { fieldKey: 'sop', label: 'Why do you want to join this program?', type: 'LONG_TEXT', step: 2, section: 'Statement', sortOrder: 1, required: false },
              { fieldKey: 'hostelRequired', label: 'Do you require hostel accommodation?', type: 'YES_NO', step: 2, section: 'Preferences', sortOrder: 2, required: false },
            ],
            _count: { applications: 4 },
          },
        ],
      },
    ],
    documents: [
      {
        id: 'dev-doc-1',
        documentType: 'MARKSHEET_12TH',
        originalName: 'rohan-12th-marksheet.pdf',
        sizeBytes: 248320,
        mimeType: 'application/pdf',
        verificationStatus: 'PENDING',
        uploadedAt: new Date(now - 2 * day).toISOString(),
        student: { fullName: 'Rohan Karthikeyan', email: 'rohan.k@example.edu' },
        application: { applicationNumber: 'INS-2026-00003' },
      },
    ],
    exportHistory: [],
    auditLogs: [
      {
        id: 'dev-audit-1',
        action: 'DEV_WORKSPACE_INITIALIZED',
        actorEmail: email || 'dev-admin',
        targetType: 'Institution',
        targetId: instId,
        ipAddress: '127.0.0.1',
        createdAt: new Date(now - 6 * day).toISOString(),
      },
    ],
    notifications: [
      {
        id: 'dev-notif-1',
        title: 'Temporary Dev Workspace Ready',
        message: 'Running in local dev mode (no PostgreSQL connected yet). Changes persist in memory until restart.',
        isRead: false,
        createdAt: new Date().toISOString(),
      },
    ],
    members: [
      {
        id: 'dev-mem-1',
        role: 'PLATFORM_SUPER_ADMIN',
        user: { id: 'dev-admin-user', fullName, email: email || 'dev-admin@local' },
      },
    ],
    campaigns: [
      {
        id: 'dev-camp-1',
        title: 'UG Admissions 2026–27',
        slug: 'ug-admissions-2026',
        closesAt: '2027-03-31',
        status: 'PUBLISHED',
        academicYearId: ayId,
      },
    ],
  };
}

const g = globalThis as unknown as { __inscrivaDevStore?: DevStore };

export function getDevStore(): DevStore {
  if (!g.__inscrivaDevStore) {
    g.__inscrivaDevStore = createSeedStore();
  }
  return g.__inscrivaDevStore;
}

export function addDevAudit(action: string, targetType: string, targetId?: string | null, actorEmail?: string | null) {
  const store = getDevStore();
  store.auditLogs.unshift({
    id: `dev-audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action,
    actorEmail: actorEmail || getDevAdminCreds().email,
    targetType,
    targetId: targetId ?? null,
    ipAddress: '127.0.0.1',
    createdAt: new Date().toISOString(),
  });
}

export function hydrateDevApplication(app: DevApplication) {
  const store = getDevStore();
  const department = store.departments.find((d) => d.id === app.departmentId) || store.departments[0];
  const course = store.courses.find((c) => c.id === app.courseId) || store.courses[0];
  const academicYear = store.academicYears.find((a) => a.id === app.academicYearId) || store.academicYears[0];
  return {
    ...app,
    department: { id: department.id, code: department.code, name: department.name },
    course: { id: course.id, code: course.code, name: course.name },
    academicYear: { id: academicYear.id, code: academicYear.code, name: academicYear.name },
    assignments: [],
    _count: { documents: 0, remarks: app.remarks.length },
  };
}

export function createDevApplication(input: {
  fullName: string;
  regNo?: string | null;
  email: string;
  phone: string;
  gender?: string | null;
  cgpa?: number | null;
  percentage?: number | null;
  departmentId: string;
  courseId: string;
  academicYearId: string;
  admissionCategory?: string;
  previousSchool?: string | null;
  passingYear?: number | null;
}) {
  const store = getDevStore();
  store.seq += 1;
  const applicationNumber = formatApplicationId(store.institution.settings.applicationIdPrefix, store.seq);
  const id = `dev-app-${Date.now()}`;
  const now = new Date().toISOString();
  const app: DevApplication = {
    id,
    applicationNumber,
    status: 'SUBMITTED',
    admissionCategory: input.admissionCategory || 'GENERAL',
    submittedAt: now,
    departmentId: input.departmentId || store.departments[0].id,
    courseId: input.courseId || store.courses[0].id,
    academicYearId: input.academicYearId || store.academicYears[0].id,
    rejectionReason: null,
    student: {
      id: `stu-${Date.now()}`,
      regNo: input.regNo || null,
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      gender: input.gender || null,
      cgpa: input.cgpa ?? null,
      percentage: input.percentage ?? null,
      previousSchool: input.previousSchool || null,
      passingYear: input.passingYear ?? null,
      district: null,
      state: null,
      dateOfBirth: null,
      boardUniversity: null,
      postalCode: null,
      guardianName: null,
      guardianPhone: null,
    },
    remarks: [],
    statusHistory: [
      { id: `h-${Date.now()}`, fromStatus: null, toStatus: 'SUBMITTED', reason: 'Registered via admin workspace', createdAt: now, actor: null },
    ],
  };
  store.applications.unshift(app);
  addDevAudit('APPLICATION_CREATED', 'Application', id);
  return hydrateDevApplication(app);
}

export function createDevDepartment(code: string, name: string) {
  const store = getDevStore();
  const dept: DevDepartment = { id: `dept-${slugify(code)}-${Date.now()}`, code, name, description: null, isActive: true };
  store.departments.push(dept);
  addDevAudit('DEPARTMENT_CREATED', 'Department', dept.id);
  return dept;
}

export function createDevCourse(input: { departmentId: string; code: string; name: string; degreeType: string; sanctionedSeats: number }) {
  const store = getDevStore();
  const course: DevCourse = {
    id: `course-${slugify(input.code)}-${Date.now()}`,
    departmentId: input.departmentId,
    code: input.code,
    name: input.name,
    degreeType: input.degreeType || 'UG',
    durationYears: 4,
    sanctionedSeats: input.sanctionedSeats,
    allocatedSeats: 0,
    isActive: true,
  };
  store.courses.push(course);
  addDevAudit('COURSE_CREATED', 'Course', course.id);
  const dept = store.departments.find((d) => d.id === course.departmentId);
  return { ...course, department: dept ? { id: dept.id, code: dept.code, name: dept.name } : { id: '', code: '', name: '' } };
}
