import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, resolveBranchId } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireRole(['OWNER', 'MANAGER', 'STAFF', 'THERAPIST']);
  if ('error' in auth) return auth.error;
  const branchId = (await resolveBranchId(req, auth.session.user))!;

  const [branch, services, therapists, rooms] = await Promise.all([
    prisma.branch.findUnique({ where: { id: branchId }, select: { id: true, code: true, name: true, branchCode: true } }),
    prisma.service.findMany({ where: { active: true }, orderBy: { id: 'asc' } }),
    prisma.therapist.findMany({ where: { branchId }, orderBy: [{ queueOrder: 'asc' }, { id: 'asc' }] }),
    prisma.room.findMany({ where: { branchId }, orderBy: { id: 'asc' } }),
  ]);
  return NextResponse.json({
    branch,
    services: services.map(({ commissionType, commissionValue, ...s }) => s),
    therapists,
    rooms,
  });
}
