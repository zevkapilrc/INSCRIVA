import type { Prisma } from '@prisma/client';
import { prisma } from './db';

const REDACTED_KEYS = new Set([
  'password',
  'passwordHash',
  'token',
  'tokenHash',
  'secret',
  'apiKey',
  'authorization',
  'cookie',
]);

function sanitizeMetadata(input: unknown): Prisma.InputJsonValue | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (REDACTED_KEYS.has(k.toLowerCase()) || REDACTED_KEYS.has(k)) {
      clean[k] = '[REDACTED]';
    } else {
      clean[k] = v;
    }
  }
  return clean as Prisma.InputJsonValue;
}

export interface AuditEntry {
  institutionId?: string | null;
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export async function recordAuditLog(entry: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        institutionId: entry.institutionId ?? null,
        actorId: entry.actorId ?? null,
        actorEmail: entry.actorEmail ?? null,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId ?? null,
        metadata: sanitizeMetadata(entry.metadata),
        ipAddress: entry.ipAddress ?? null,
        userAgent: entry.userAgent?.slice(0, 255) ?? null,
      },
    });
  } catch (err) {
    // Audit logging should never crash the request, but must surface in structured logs
    console.error('[AUDIT_LOG_FAILURE]', entry.action, err);
  }
}
