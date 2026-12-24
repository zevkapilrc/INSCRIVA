import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const registerInstitutionSchema = z.object({
  institutionName: z.string().trim().min(3, 'Institution name must be at least 3 characters').max(120),
  institutionCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,20}$/, 'Use 2–20 uppercase letters, digits, or hyphens'),
  institutionEmail: z.string().trim().email('Enter a valid institution email').toLowerCase(),
  phone: z.string().trim().max(20).optional(),
  city: z.string().trim().max(60).optional(),
  state: z.string().trim().max(60).optional(),
  adminName: z.string().trim().min(2, 'Admin full name is required').max(80),
  adminEmail: z.string().trim().email('Enter a valid admin email').toLowerCase(),
  adminPassword: z
    .string()
    .min(10, 'Password must be at least 10 characters')
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/[a-z]/, 'Password must include a lowercase letter')
    .regex(/\d/, 'Password must include a digit'),
});

export const departmentSchema = z.object({
  code: z.string().trim().toUpperCase().min(2).max(20),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional(),
  headName: z.string().trim().max(80).optional(),
  headEmail: z.string().trim().email().optional().or(z.literal('')),
  isActive: z.boolean().optional(),
});

export const courseSchema = z.object({
  departmentId: z.string().min(1, 'Department is required'),
  academicYearId: z.string().optional().nullable(),
  code: z.string().trim().toUpperCase().min(2).max(24),
  name: z.string().trim().min(2).max(140),
  degreeType: z.string().trim().min(2).max(40),
  durationYears: z.coerce.number().min(0.5).max(10).default(4),
  specialization: z.string().trim().max(100).optional(),
  sanctionedSeats: z.coerce.number().int().min(1).max(5000),
  admissionFee: z.coerce.number().min(0).max(10000000).optional().nullable(),
  isAcceptingApps: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const academicYearSchema = z.object({
  name: z.string().trim().min(4).max(40),
  code: z.string().trim().toUpperCase().min(2).max(20),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  isCurrent: z.boolean().optional(),
});

export const campaignSchema = z.object({
  academicYearId: z.string().min(1),
  title: z.string().trim().min(3).max(120),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{3,64}$/).optional(),
  description: z.string().trim().max(1000).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'PAUSED', 'CLOSED', 'ARCHIVED']).optional(),
  opensAt: z.string().optional().nullable(),
  closesAt: z.string().optional().nullable(),
  confirmationMessage: z.string().trim().max(1000).optional(),
});

export const applicationCreateSchema = z.object({
  // Student personal info
  fullName: z.string().trim().min(2, 'Use 2 or more letters').max(100),
  regNo: z.string().trim().regex(/^[A-Za-z0-9-]{4,24}$/, 'Use 4–24 letters, digits, or hyphens').optional().or(z.literal('')),
  dateOfBirth: z.string().optional().nullable(),
  gender: z.string().trim().max(24).optional(),
  email: z.string().trim().email('Enter a valid email').toLowerCase(),
  phone: z.string().trim().regex(/^[+]?[0-9\s-]{8,16}$/, 'Enter a valid phone number'),
  alternatePhone: z.string().trim().max(20).optional(),
  address: z.string().trim().max(300).optional(),
  district: z.string().trim().max(60).optional(),
  state: z.string().trim().max(60).optional(),
  postalCode: z.string().trim().max(16).optional(),
  nationality: z.string().trim().max(60).optional(),
  guardianName: z.string().trim().max(100).optional(),
  guardianPhone: z.string().trim().max(20).optional(),
  emergencyContact: z.string().trim().max(20).optional(),
  // Academic info
  previousSchool: z.string().trim().max(160).optional(),
  boardUniversity: z.string().trim().max(120).optional(),
  qualification: z.string().trim().max(80).optional(),
  passingYear: z.coerce.number().int().min(1970).max(2035).optional().nullable(),
  marksObtained: z.coerce.number().min(0).max(10000).optional().nullable(),
  maxMarks: z.coerce.number().min(1).max(10000).optional().nullable(),
  percentage: z.coerce.number().min(0).max(100).optional().nullable(),
  cgpa: z.coerce.number().min(0).max(10).optional().nullable(),
  // Admission info
  academicYearId: z.string().min(1, 'Academic year is required'),
  campaignId: z.string().optional().nullable(),
  departmentId: z.string().min(1, 'Department is required'),
  courseId: z.string().min(1, 'Course is required'),
  formVersionId: z.string().optional().nullable(),
  specialization: z.string().trim().max(100).optional(),
  admissionCategory: z.string().trim().max(40).default('GENERAL'),
  source: z.string().trim().max(60).optional(),
  idempotencyKey: z.string().trim().max(100).optional(),
  consentAccepted: z.boolean().optional(),
  responses: z.record(z.unknown()).optional(),
});

export const applicationUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  regNo: z.string().trim().max(24).optional().nullable(),
  email: z.string().trim().email().toLowerCase().optional(),
  phone: z.string().trim().max(20).optional(),
  gender: z.string().trim().max(24).optional().nullable(),
  cgpa: z.coerce.number().min(0).max(10).optional().nullable(),
  percentage: z.coerce.number().min(0).max(100).optional().nullable(),
  departmentId: z.string().optional(),
  courseId: z.string().optional(),
  specialization: z.string().trim().max(100).optional().nullable(),
  admissionCategory: z.string().trim().max(40).optional(),
  previousSchool: z.string().trim().max(160).optional().nullable(),
  boardUniversity: z.string().trim().max(120).optional().nullable(),
  passingYear: z.coerce.number().int().min(1970).max(2035).optional().nullable(),
  district: z.string().trim().max(60).optional().nullable(),
  state: z.string().trim().max(60).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  guardianName: z.string().trim().max(100).optional().nullable(),
  guardianPhone: z.string().trim().max(20).optional().nullable(),
});

export const transitionSchema = z.object({
  toStatus: z.enum([
    'SUBMITTED',
    'INITIAL_SCREENING',
    'DOCUMENT_VERIFICATION',
    'UNDER_REVIEW',
    'APPROVED',
    'REJECTED',
    'WAITLISTED',
    'ENROLLMENT_CONFIRMED',
    'WITHDRAWN',
  ]),
  reason: z.string().trim().max(1000).optional(),
  seatCategory: z.string().trim().max(40).optional(),
});

export const remarkSchema = z.object({
  content: z.string().trim().min(2).max(2000),
  isInternal: z.boolean().default(true),
});

export const assignOfficerSchema = z.object({
  officerId: z.string().min(1),
  notes: z.string().trim().max(500).optional(),
});

export const formFieldSchema = z.object({
  fieldKey: z.string().trim().regex(/^[a-zA-Z][a-zA-Z0-9_]{1,63}$/, 'Invalid field key'),
  label: z.string().trim().min(1).max(160),
  description: z.string().trim().max(400).optional(),
  placeholder: z.string().trim().max(160).optional(),
  type: z.enum([
    'SHORT_TEXT',
    'LONG_TEXT',
    'EMAIL',
    'PHONE',
    'NUMBER',
    'DATE',
    'DROPDOWN',
    'MULTI_SELECT',
    'RADIO',
    'CHECKBOX',
    'FILE_UPLOAD',
    'ADDRESS',
    'SECTION_HEADING',
    'PARAGRAPH',
    'YES_NO',
    'CONSENT',
  ]),
  step: z.coerce.number().int().min(1).max(10).default(1),
  section: z.string().trim().min(1).max(80).default('General'),
  sortOrder: z.coerce.number().int().min(0).default(0),
  required: z.boolean().default(false),
  options: z.array(z.string().trim().min(1)).optional().nullable(),
  validationRules: z.record(z.unknown()).optional().nullable(),
  conditionalLogic: z.record(z.unknown()).optional().nullable(),
  courseId: z.string().optional().nullable(),
});

export const formCreateSchema = z.object({
  title: z.string().trim().min(3).max(140),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{3,64}$/).optional(),
  description: z.string().trim().max(1000).optional(),
  campaignId: z.string().optional().nullable(),
  closesAt: z.string().optional().nullable(),
  confirmationMessage: z.string().trim().max(1000).optional(),
  fields: z.array(formFieldSchema).min(1, 'At least one field is required'),
});

export const inviteMemberSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  role: z.enum([
    'INSTITUTION_ADMIN',
    'ADMISSION_OFFICER',
    'APPLICATION_REVIEWER',
    'DOCUMENT_VERIFICATION_OFFICER',
    'READ_ONLY_AUDITOR',
  ]),
});

export const exportRequestSchema = z.object({
  columns: z.array(z.string()).min(1, 'Select at least one column'),
  filters: z
    .object({
      q: z.string().optional(),
      status: z.string().optional(),
      departmentId: z.string().optional(),
      courseId: z.string().optional(),
      academicYearId: z.string().optional(),
      dateFrom: z.string().optional(),
      dateTo: z.string().optional(),
      ids: z.array(z.string()).optional(),
    })
    .default({}),
  previewOnly: z.boolean().optional(),
});

export const documentVerifySchema = z.object({
  status: z.enum(['PENDING', 'VERIFIED', 'REJECTED', 'RESUBMISSION_REQUIRED']),
  remarks: z.string().trim().max(1000).optional(),
});
