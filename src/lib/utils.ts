import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function formatApplicationId(prefix: string, seq: number, year = new Date().getFullYear()): string {
  const padded = String(seq).padStart(5, '0');
  return `${prefix.toUpperCase()}-${year}-${padded}`;
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  );
}

export function formatDate(value: Date | string | null | undefined): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status = 400, code = 'BAD_REQUEST') {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

export function jsonError(error: unknown) {
  if (error instanceof AppError) {
    return Response.json({ error: error.message, code: error.code }, { status: error.status });
  }
  if (error && typeof error === 'object' && 'issues' in error) {
    const zodErr = error as { issues: Array<{ path: (string | number)[]; message: string }> };
    return Response.json(
      {
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: zodErr.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
      },
      { status: 422 },
    );
  }
  if (error && typeof error === 'object' && 'name' in error) {
    const name = String((error as { name?: unknown }).name);
    const message = 'message' in error ? String((error as { message?: unknown }).message) : '';
    if (
      name === 'PrismaClientInitializationError' ||
      message.includes('Environment variable not found: DATABASE_URL') ||
      message.includes("Can't reach database server")
    ) {
      return Response.json(
        {
          error:
            'Database is not connected. Copy .env.example to .env, set a valid PostgreSQL DATABASE_URL and DIRECT_URL, and run `npm run db:push && npm run db:seed`.',
          code: 'DATABASE_UNAVAILABLE',
        },
        { status: 503 },
      );
    }
    if (name === 'PrismaClientKnownRequestError') {
      const code = 'code' in error ? String((error as { code?: unknown }).code) : '';
      if (code === 'P2002') {
        return Response.json({ error: 'A record with this unique value already exists.', code }, { status: 409 });
      }
      if (code === 'P2025') {
        return Response.json({ error: 'Requested record was not found.', code }, { status: 404 });
      }
      if (code === 'P2021') {
        return Response.json(
          { error: 'Database tables are not migrated yet. Run `npm run db:push` or `npm run db:deploy`.', code },
          { status: 503 },
        );
      }
    }
  }
  console.error('[INSCRIVA ERROR]', error);
  return Response.json({ error: 'Internal server error', code: 'INTERNAL_ERROR' }, { status: 500 });
}
