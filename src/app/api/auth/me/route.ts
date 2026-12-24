import { getAuthContext } from '@/lib/auth';
import { jsonError } from '@/lib/utils';

export async function GET() {
  try {
    const ctx = await getAuthContext();
    if (!ctx) {
      return Response.json({ user: null }, { status: 200 });
    }
    return Response.json({
      user: {
        id: ctx.userId,
        email: ctx.email,
        fullName: ctx.fullName,
        isSuperAdmin: ctx.isSuperAdmin,
        role: ctx.role,
        activeInstitutionId: ctx.institutionId,
        memberships: ctx.memberships,
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
