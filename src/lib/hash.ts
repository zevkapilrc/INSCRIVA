import crypto from 'node:crypto';

export function computeSchemaHash(fields: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(fields)).digest('hex').slice(0, 16);
}
