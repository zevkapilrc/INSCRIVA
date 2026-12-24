import type { ApplicationStatus, UserRole } from '@prisma/client';
import { canTransitionStatus } from './rbac';

export interface WorkflowStageDef {
  statusKey: ApplicationStatus;
  label: string;
  description: string;
  sortOrder: number;
  isTerminal: boolean;
  slaHours: number | null;
  allowedRoles: UserRole[];
}

export const DEFAULT_WORKFLOW_STAGES: WorkflowStageDef[] = [
  {
    statusKey: 'SUBMITTED',
    label: 'Application Submitted',
    description: 'Initial submission received from student.',
    sortOrder: 1,
    isTerminal: false,
    slaHours: 24,
    allowedRoles: ['INSTITUTION_ADMIN', 'ADMISSION_OFFICER'],
  },
  {
    statusKey: 'INITIAL_SCREENING',
    label: 'Initial Screening',
    description: 'Basic eligibility and completeness check.',
    sortOrder: 2,
    isTerminal: false,
    slaHours: 48,
    allowedRoles: ['INSTITUTION_ADMIN', 'ADMISSION_OFFICER', 'APPLICATION_REVIEWER'],
  },
  {
    statusKey: 'DOCUMENT_VERIFICATION',
    label: 'Document Verification',
    description: 'Uploaded certificates and marksheets under verification.',
    sortOrder: 3,
    isTerminal: false,
    slaHours: 72,
    allowedRoles: ['INSTITUTION_ADMIN', 'ADMISSION_OFFICER', 'DOCUMENT_VERIFICATION_OFFICER'],
  },
  {
    statusKey: 'UNDER_REVIEW',
    label: 'Under Review',
    description: 'Academic review by admission committee.',
    sortOrder: 4,
    isTerminal: false,
    slaHours: 72,
    allowedRoles: ['INSTITUTION_ADMIN', 'ADMISSION_OFFICER', 'APPLICATION_REVIEWER'],
  },
  {
    statusKey: 'WAITLISTED',
    label: 'Waitlisted',
    description: 'Eligible candidate awaiting seat availability.',
    sortOrder: 5,
    isTerminal: false,
    slaHours: null,
    allowedRoles: ['INSTITUTION_ADMIN', 'ADMISSION_OFFICER'],
  },
  {
    statusKey: 'APPROVED',
    label: 'Approved',
    description: 'Admission offer approved by authorized officer.',
    sortOrder: 6,
    isTerminal: false,
    slaHours: 120,
    allowedRoles: ['INSTITUTION_ADMIN', 'ADMISSION_OFFICER'],
  },
  {
    statusKey: 'ENROLLMENT_CONFIRMED',
    label: 'Enrollment Confirmed',
    description: 'Seat allocated and enrollment finalized.',
    sortOrder: 7,
    isTerminal: true,
    slaHours: null,
    allowedRoles: ['INSTITUTION_ADMIN', 'ADMISSION_OFFICER'],
  },
  {
    statusKey: 'REJECTED',
    label: 'Rejected',
    description: 'Application declined with documented reason.',
    sortOrder: 8,
    isTerminal: true,
    slaHours: null,
    allowedRoles: ['INSTITUTION_ADMIN', 'ADMISSION_OFFICER'],
  },
  {
    statusKey: 'WITHDRAWN',
    label: 'Withdrawn',
    description: 'Withdrawn by applicant or administrator.',
    sortOrder: 9,
    isTerminal: true,
    slaHours: null,
    allowedRoles: ['INSTITUTION_ADMIN', 'ADMISSION_OFFICER'],
  },
];

export const DEFAULT_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  SUBMITTED: ['INITIAL_SCREENING', 'DOCUMENT_VERIFICATION', 'UNDER_REVIEW', 'REJECTED', 'WITHDRAWN'],
  INITIAL_SCREENING: ['DOCUMENT_VERIFICATION', 'UNDER_REVIEW', 'WAITLISTED', 'REJECTED', 'WITHDRAWN'],
  DOCUMENT_VERIFICATION: ['UNDER_REVIEW', 'INITIAL_SCREENING', 'WAITLISTED', 'APPROVED', 'REJECTED', 'WITHDRAWN'],
  UNDER_REVIEW: ['APPROVED', 'WAITLISTED', 'REJECTED', 'DOCUMENT_VERIFICATION', 'WITHDRAWN'],
  WAITLISTED: ['APPROVED', 'REJECTED', 'WITHDRAWN'],
  APPROVED: ['ENROLLMENT_CONFIRMED', 'WAITLISTED', 'REJECTED', 'WITHDRAWN'],
  ENROLLMENT_CONFIRMED: ['WITHDRAWN'],
  REJECTED: ['UNDER_REVIEW'],
  WITHDRAWN: [],
};

export interface TransitionCheckResult {
  allowed: boolean;
  error?: string;
  allocatesSeat: boolean;
  releasesSeat: boolean;
  requiresReason: boolean;
}

export function validateTransition(
  fromStatus: ApplicationStatus,
  toStatus: ApplicationStatus,
  role: UserRole,
  reason?: string | null,
): TransitionCheckResult {
  if (fromStatus === toStatus) {
    return { allowed: false, error: 'Application is already in this stage.', allocatesSeat: false, releasesSeat: false, requiresReason: false };
  }

  const allowedTargets = DEFAULT_TRANSITIONS[fromStatus] ?? [];
  if (!allowedTargets.includes(toStatus)) {
    return {
      allowed: false,
      error: `Invalid transition from ${fromStatus} to ${toStatus}.`,
      allocatesSeat: false,
      releasesSeat: false,
      requiresReason: false,
    };
  }

  if (!canTransitionStatus(role, toStatus)) {
    return {
      allowed: false,
      error: `Your role (${role}) is not authorized to move applications to ${toStatus}.`,
      allocatesSeat: false,
      releasesSeat: false,
      requiresReason: false,
    };
  }

  const requiresReason = toStatus === 'REJECTED' || toStatus === 'WITHDRAWN';
  if (requiresReason && (!reason || reason.trim().length < 5)) {
    return {
      allowed: false,
      error: `A reason of at least 5 characters is required when moving to ${toStatus}.`,
      allocatesSeat: false,
      releasesSeat: false,
      requiresReason: true,
    };
  }

  const allocatesSeat = toStatus === 'ENROLLMENT_CONFIRMED' && fromStatus !== 'ENROLLMENT_CONFIRMED';
  const releasesSeat = fromStatus === 'ENROLLMENT_CONFIRMED' && toStatus === 'WITHDRAWN';

  return { allowed: true, allocatesSeat, releasesSeat, requiresReason };
}

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  SUBMITTED: 'Submitted',
  INITIAL_SCREENING: 'Initial Screening',
  DOCUMENT_VERIFICATION: 'Document Verification',
  UNDER_REVIEW: 'Under Review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  WAITLISTED: 'Waitlisted',
  ENROLLMENT_CONFIRMED: 'Enrolled',
  WITHDRAWN: 'Withdrawn',
};
