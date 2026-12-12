import { NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

/** List branches. OWNER sees all branches; branch-assigned staff see their own branch. */
export async function GET() {
  const auth = await requireRole(['OWNER', 'MANAGER', 'STAFF', 'THERAPIST']);
  if ('error' in auth) return auth.error;
  const user = auth.session.user;

  const where = user.role === 'OWNER' ? undefined : user.branchId ? { id: user.branchId } : { active: true };
  const branches = await prisma.branch.findMany({
    where,
    include: {
      _count: { select: { rooms: true, therapists: true, users: true, bills: true } },
    },
    orderBy: [{ isMain: 'desc' }, { id: 'asc' }],
  });
  return NextResponse.json(branches);
}

const createBody = z.object({
  code: z.string().min(2).max(12),
  name: z.string().min(1).max(120),
  branchCode: z.string().min(1).max(20).default('00001'),
  address: z.string().max(300).default(''),
  phone: z.string().max(40).default(''),
});

export async function POST(req: Request) {
  const auth = await requireRole(['OWNER']);
  if ('error' in auth) return auth.error;
  const parsed = createBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'ข้อมูลสาขาไม่ถูกต้อง' }, { status: 400 });
  const d = parsed.data;

  try {
    const branch = await prisma.$transaction(async (tx) => {
      const created = await tx.branch.create({
        data: {
          code: d.code.trim().toUpperCase(),
          name: d.name.trim(),
          branchCode: d.branchCode.trim(),
          address: d.address.trim(),
          phone: d.phone.trim(),
        },
      });
      // Seed 2 starter beds so the branch is immediately usable
      await tx.room.createMany({
        data: [
          { branchId: created.id, name: 'เตียง 01' },
          { branchId: created.id, name: 'เตียง 02' },
        ],
      });
      return created;
    });
    return NextResponse.json(branch, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
      return NextResponse.json({ error: 'รหัสสาขานี้ซ้ำในระบบ' }, { status: 409 });
    throw e;
  }
}

const patchBody = z.object({
  id: z.number().int(),
  name: z.string().min(1).max(120).optional(),
  branchCode: z.string().min(1).max(20).optional(),
  address: z.string().max(300).optional(),
  phone: z.string().max(40).optional(),
  active: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  const auth = await requireRole(['OWNER']);
  if ('error' in auth) return auth.error;
  const parsed = patchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'ข้อมูลแก้ไขสาขาไม่ถูกต้อง' }, { status: 400 });
  const { id, ...data } = parsed.data;
  const updated = await prisma.branch.update({ where: { id }, data });
  return NextResponse.json(updated);
}
