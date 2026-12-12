import { getServerSession } from 'next-auth';
import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { authOptions } from './auth';
import { prisma } from './prisma';
import { ACCESS_CLIENT, ROLE_LABEL_CLIENT, type Role } from './roles';

export const ROLE_LABEL = ROLE_LABEL_CLIENT;
export const ACCESS = ACCESS_CLIENT;

export type AuthUser = { id: string; role: Role; name?: string | null; branchId?: number | null };

export async function requireRole(roles: Role[]) {
  // 1. Trusted server-to-server proxy headers from Frontend (verified by shared NEXTAUTH_SECRET)
  const h = headers();
  const internalSecret = h.get('x-internal-secret');
  const expectedSecret = process.env.NEXTAUTH_SECRET;
  const headerRole = h.get('x-user-role') as Role | null;
  if (
    expectedSecret &&
    internalSecret === expectedSecret &&
    headerRole &&
    ['OWNER', 'MANAGER', 'STAFF', 'THERAPIST'].includes(headerRole)
  ) {
    if (!roles.includes(headerRole))
      return { error: NextResponse.json({ error: 'ไม่มีสิทธิ์ใช้งาน' }, { status: 403 }) } as const;
    const headerBranch = h.get('x-user-branch-id');
    return {
      session: {
        user: {
          id: h.get('x-user-id') ?? 'system',
          role: headerRole,
          name: decodeURIComponent(h.get('x-user-name') ?? ''),
          branchId: headerBranch ? Number(headerBranch) : null,
        } as AuthUser,
      },
    } as const;
  }

  // 2. Direct NextAuth JWT cookie (same-origin or shared cookie domain)
  const session = await getServerSession(authOptions);
  if (session?.user?.role) {
    if (!roles.includes(session.user.role))
      return { error: NextResponse.json({ error: 'ไม่มีสิทธิ์ใช้งาน' }, { status: 403 }) } as const;
    return { session: { user: session.user as AuthUser } } as const;
  }

  return { error: NextResponse.json({ error: 'กรุณาเข้าสู่ระบบ' }, { status: 401 }) } as const;
}

async function getDefaultBranchId(): Promise<number> {
  const b = await prisma.branch.findFirst({ orderBy: [{ isMain: 'desc' }, { id: 'asc' }], select: { id: true } });
  if (!b) throw new Error('NO_BRANCH');
  return b.id;
}

/**
 * Resolve active branchId for a request.
 * - Non-OWNER users are strictly locked to their assigned branchId.
 * - OWNER can pass ?branchId=, x-branch-id header, or lamun_branch cookie (or 'all' when allowAll is true).
 */
export async function resolveBranchId(req: Request, user: AuthUser, opts?: { allowAll?: boolean }): Promise<number | null> {
  if (user.role !== 'OWNER') {
    if (user.branchId) return user.branchId;
    if (user.id && user.id !== 'system') {
      const dbUser = await prisma.user.findUnique({ where: { id: user.id }, select: { branchId: true } });
      if (dbUser?.branchId) return dbUser.branchId;
    }
    return getDefaultBranchId();
  }

  const sp = new URL(req.url).searchParams.get('branchId');
  const hdr = req.headers.get('x-branch-id');
  const ck = cookies().get('lamun_branch')?.value;
  const raw = sp ?? hdr ?? ck;

  if (opts?.allowAll && raw === 'all') return null;
  if (raw && raw !== 'all') {
    const id = Number(raw);
    if (Number.isInteger(id) && id > 0) {
      const exists = await prisma.branch.findUnique({ where: { id }, select: { id: true } });
      if (exists) return exists.id;
    }
  }
  return getDefaultBranchId();
}
