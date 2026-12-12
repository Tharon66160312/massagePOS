import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireRole, resolveBranchId } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireRole(['OWNER', 'MANAGER', 'STAFF']);
  if ('error' in auth) return auth.error;
  const branchId = (await resolveBranchId(req, auth.session.user))!;
  const [services, rooms] = await Promise.all([
    prisma.service.findMany({ orderBy: { id: 'asc' } }),
    prisma.room.findMany({ where: { branchId }, orderBy: { id: 'asc' } }),
  ]);
  return NextResponse.json({ services, rooms });
}

const createBody = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(300).optional(),
  minutes: z.number().int().min(0),
  price: z.number().int().min(0),
  category: z.string().min(1).max(60),
  tint: z.string().max(20).default('#e9eedf'),
  commissionType: z.enum(['PERCENT', 'FIXED']).default('PERCENT'),
  commissionValue: z.number().int().min(0).default(40),
});

export async function POST(req: Request) {
  const auth = await requireRole(['OWNER', 'MANAGER']);
  if ('error' in auth) return auth.error;
  const parsed = createBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'ข้อมูลบริการไม่ถูกต้อง' }, { status: 400 });
  const svc = await prisma.service.create({ data: parsed.data });
  return NextResponse.json(svc, { status: 201 });
}

const patchBody = z.object({
  id: z.number().int(),
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(300).nullable().optional(),
  minutes: z.number().int().min(0).optional(),
  price: z.number().int().min(0).optional(),
  category: z.string().min(1).max(60).optional(),
  commissionType: z.enum(['PERCENT', 'FIXED']).optional(),
  commissionValue: z.number().int().min(0).optional(),
  active: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  const auth = await requireRole(['OWNER', 'MANAGER']);
  if ('error' in auth) return auth.error;
  const parsed = patchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'ข้อมูลแก้ไขบริการไม่ถูกต้อง' }, { status: 400 });
  const { id, ...data } = parsed.data;
  const updated = await prisma.service.update({ where: { id }, data });
  return NextResponse.json(updated);
}
