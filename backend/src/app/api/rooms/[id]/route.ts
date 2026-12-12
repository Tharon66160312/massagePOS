import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireRole, resolveBranchId } from '@/lib/rbac';

/** Mark a room as available after cleaning (branch-checked). */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireRole(['OWNER', 'MANAGER', 'STAFF']);
  if ('error' in auth) return auth.error;
  const parsed = z.object({ status: z.enum(['AVAILABLE', 'CLEANING']) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'สถานะไม่ถูกต้อง' }, { status: 400 });
  const existing = await prisma.room.findUnique({ where: { id: Number(params.id) } });
  if (!existing) return NextResponse.json({ error: 'ไม่พบห้อง' }, { status: 404 });
  if (auth.session.user.role !== 'OWNER') {
    const userBranchId = await resolveBranchId(req, auth.session.user);
    if (existing.branchId !== userBranchId)
      return NextResponse.json({ error: 'ไม่มีสิทธิ์แก้ไขห้องของสาขาอื่น' }, { status: 403 });
  }
  const room = await prisma.room.update({ where: { id: existing.id }, data: parsed.data });
  return NextResponse.json(room);
}
