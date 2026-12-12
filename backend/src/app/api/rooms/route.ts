import { NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireRole, resolveBranchId } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const auth = await requireRole(['OWNER', 'MANAGER']);
  if ('error' in auth) return auth.error;
  const branchId = (await resolveBranchId(req, auth.session.user))!;
  const parsed = z.object({ name: z.string().min(1).max(60) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'กรุณาระบุชื่อห้อง/เตียง' }, { status: 400 });
  try {
    const room = await prisma.room.create({ data: { branchId, name: parsed.data.name.trim() } });
    return NextResponse.json(room, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
      return NextResponse.json({ error: 'ชื่อห้อง/เตียงนี้มีอยู่แล้วในสาขานี้' }, { status: 409 });
    throw e;
  }
}
