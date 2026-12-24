import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const ALLOWED_DOCUMENT_TYPES = [
  'STUDENT_PHOTO',
  'MARKSHEET_10TH',
  'MARKSHEET_12TH',
  'TRANSFER_CERTIFICATE',
  'COMMUNITY_CERTIFICATE',
  'INCOME_CERTIFICATE',
  'IDENTITY_PROOF',
  'OTHER',
] as const;

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const MAGIC_SIGNATURES: Array<{ mime: string; bytes: number[]; ext: string }> = [
  { mime: 'application/pdf', bytes: [0x25, 0x50, 0x44, 0x46], ext: '.pdf' },
  { mime: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47], ext: '.png' },
  { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff], ext: '.jpg' },
];

export function detectMimeFromBuffer(buf: Buffer): { mime: string; ext: string } | null {
  for (const sig of MAGIC_SIGNATURES) {
    if (buf.length >= sig.bytes.length && sig.bytes.every((b, idx) => buf[idx] === b)) {
      return { mime: sig.mime, ext: sig.ext };
    }
  }
  // WebP check: "RIFF".... "WEBP"
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: '.webp' };
  }
  return null;
}

export function isS3Configured(): boolean {
  return Boolean(
    process.env.STORAGE_PROVIDER === 's3' &&
      process.env.S3_BUCKET &&
      process.env.S3_ACCESS_KEY_ID &&
      process.env.S3_SECRET_ACCESS_KEY,
  );
}

const LOCAL_PRIVATE_ROOT = path.resolve(process.cwd(), 'storage', 'private');

export async function storePrivateObject(
  institutionId: string,
  buffer: Buffer,
  ext: string,
): Promise<{ storageKey: string; checksumSha256: string }> {
  const checksumSha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const fileId = crypto.randomUUID();
  const safeInst = institutionId.replace(/[^a-zA-Z0-9_-]/g, '');
  const storageKey = `${safeInst}/${fileId}${ext}`;

  if (isS3Configured()) {
    // S3-compatible adapter hook: configure @aws-sdk/client-s3 in production deployments.
    throw new Error(
      'S3 storage adapter requires @aws-sdk/client-s3 and valid S3 credentials. Set STORAGE_PROVIDER=local for private local storage.',
    );
  }

  const targetPath = path.resolve(LOCAL_PRIVATE_ROOT, storageKey);
  if (!targetPath.startsWith(LOCAL_PRIVATE_ROOT)) {
    throw new Error('Invalid storage path.');
  }
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, buffer);

  return { storageKey, checksumSha256 };
}

export async function readPrivateObject(storageKey: string): Promise<Buffer> {
  if (isS3Configured()) {
    throw new Error('S3 storage adapter is not initialized in this runtime.');
  }
  const targetPath = path.resolve(LOCAL_PRIVATE_ROOT, storageKey);
  if (!targetPath.startsWith(LOCAL_PRIVATE_ROOT)) {
    throw new Error('Invalid storage path.');
  }
  return fs.readFile(targetPath);
}
