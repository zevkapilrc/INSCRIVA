import type { UserRole, ApplicationStatus } from '@prisma/client';

export type Permission =
  | 'platform:manage'
  | 'institution:manage'
  | 'users:manage'
  | 'departments:manage'
  | 'courses:manage'
  | 'seats:manage'
  | 'forms:manage'
  | 'campaigns:manage'
  | 'applications:read'
  | 'applications:create'
  | 'applications:update'
  | 'applications:delete'
  | 'applications:assign'
  | 'applications:transition'
  | 'applications:approve'
  | 'applications:reject'
  | 'applications:remark'
  | 'documents:read'
  | 'documents:upload'
  | 'documents:verify'
  | 'exports:read'
  | 'exports:create'
  | 'analytics:read'
  | 'audit:read'
  | 'settings:manage';

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  PLATFORM_SUPER_ADMIN: [
    'platform:manage',
    'institution:manage',
    'users:manage',
    'departments:manage',
    'courses:manage',
    'seats:manage',
    'forms:manage',
    'campaigns:manage',
    'applications:read',
    'applications:create',
    'applications:update',
    'applications:delete',
    'applications:assign',
    'applications:transition',
    'applications:approve',
    'applications:reject',
    'applications:remark',
    'documents:read',
    'documents:upload',
    'documents:verify',
    'exports:read',
    'exports:create',
    'analytics:read',
    'audit:read',
    'settings:manage',
  ],
  INSTITUTION_ADMIN: [
    'institution:manage',
    'users:manage',
    'departments:manage',
    'courses:manage',
    'seats:manage',
    'forms:manage',
    'campaigns:manage',
    'applications:read',
    'applications:create',
    'applications:update',
    'applications:delete',
    'applications:assign',
    'applications:transition',
    'applications:approve',
    'applications:reject',
    'applications:remark',
    'documents:read',
    'documents:upload',
    'documents:verify',
    'exports:read',
    'exports:create',
    'analytics:read',
    'audit:read',
    'settings:manage',
  ],
  ADMISSION_OFFICER: [
    'applications:read',
    'applications:create',
    'applications:update',
    'applications:assign',
    'applications:transition',
    'applications:approve',
    'applications:reject',
    'applications:remark',
    'documents:read',
    'documents:upload',
    'documents:verify',
    'exports:read',
    'exports:create',
    'analytics:read',
  ],
  APPLICATION_REVIEWER: [
    'applications:read',
    'applications:transition',
    'applications:remark',
    'documents:read',
    'analytics:read',
  ],
  DOCUMENT_VERIFICATION_OFFICER: [
    'applications:read',
    'applications:remark',
    'documents:read',
    'documents:verify',
  ],
  READ_ONLY_AUDITOR: [
    'applications:read',
    'documents:read',
    'exports:read',
    'analytics:read',
    'audit:read',
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function canTransitionStatus(role: UserRole, toStatus: ApplicationStatus): boolean {
  if (role === 'PLATFORM_SUPER_ADMIN' || role === 'INSTITUTION_ADMIN') {
    return true;
  }
  if (toStatus === 'APPROVED' || toStatus === 'ENROLLMENT_CONFIRMED') {
    return hasPermission(role, 'applications:approve');
  }
  if (toStatus === 'REJECTED') {
    return hasPermission(role, 'applications:reject');
  }
  if (toStatus === 'DOCUMENT_VERIFICATION') {
    return hasPermission(role, 'applications:transition') || hasPermission(role, 'documents:verify');
  }
  return hasPermission(role, 'applications:transition');
}

export const ROLE_LABELS: Record<UserRole, string> = {
  PLATFORM_SUPER_ADMIN: 'Platform Super Admin',
  INSTITUTION_ADMIN: 'Institution Admin',
  ADMISSION_OFFICER: 'Admission Officer',
  APPLICATION_REVIEWER: 'Application Reviewer',
  DOCUMENT_VERIFICATION_OFFICER: 'Document Verifier',
  READ_ONLY_AUDITOR: 'Read-Only Auditor',
};
