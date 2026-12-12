import { NextResponse } from 'next/server';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireRole, resolveBranchId } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireRole(['OWNER', 'MANAGER', 'STAFF']);
  if ('error' in auth) return auth.error;
  const branchId = (await resolveBranchId(req, auth.session.user))!;

  const [therapists, users] = await Promise.all([
    prisma.therapist.findMany({ where: { branchId }, orderBy: [{ queueOrder: 'asc' }, { id: 'asc' }] }),
    prisma.user.findMany({
      where: auth.session.user.role === 'OWNER' ? { OR: [{ branchId }, { branchId: null }] } : { branchId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        branchId: true,
        branch: { select: { name: true, code: true } },
        therapistId: true,
      },
      orderBy: { email: 'asc' },
    }),
  ]);
  return NextResponse.json({ therapists, users });
}

const createBody = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('therapist'),
    name: z.string().min(1).max(120),
    specialty: z.string().max(120).optional(),
    years: z.number().int().min(0).default(1),
  }),
  z.object({
    kind: z.literal('user'),
    name: z.string().min(1).max(120),
    email: z.string().email(),
    password: z.string().min(4).max(100),
    role: z.enum(['OWNER', 'MANAGER', 'STAFF', 'THERAPIST']),
    therapistId: z.number().int().nullable().optional(),
  }),
]);

export async function POST(req: Request) {
  const auth = await requireRole(['OWNER', 'MANAGER']);
  if ('error' in auth) return auth.error;
  const branchId = (await resolveBranchId(req, auth.session.user))!;
  const parsed = createBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'ข้อมูลไม่ครบถ้วน' }, { status: 400 });
  const d = parsed.data;

  if (d.kind === 'therapist') {
    const maxOrder = await prisma.therapist.aggregate({ where: { branchId }, _max: { queueOrder: true } });
    const t = await prisma.therapist.create({
      data: {
        branchId,
        name: d.name.trim(),
        specialty: d.specialty?.trim() || 'นวดไทย',
        years: d.years,
        queueOrder: (maxOrder._max.queueOrder ?? 0) + 1,
      },
    });
    return NextResponse.json(t, { status: 201 });
  }

  try {
    const u = await prisma.user.create({
      data: {
        name: d.name.trim(),
        email: d.email.toLowerCase().trim(),
        passwordHash: await bcrypt.hash(d.password, 10),
        role: d.role,
        branchId: d.role === 'OWNER' ? null : branchId,
        therapistId: d.therapistId || null,
      },
      select: { id: true, email: true, name: true, role: true, branchId: true, therapistId: true },
    });
    return NextResponse.json(u, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
      return NextResponse.json({ error: 'อีเมลหรือหมอนวดนี้ผูกกับบัญชีอื่นแล้ว' }, { status: 409 });
    throw e;
  }
}

const patchBody = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('therapist_status'),
    id: z.number().int(),
    status: z.enum(['AVAILABLE', 'IN_SERVICE', 'OFF_SHIFT']),
  }),
  z.object({
    action: z.literal('rotate_queue'),
    id: z.number().int(),
  }),
  z.object({
    action: z.literal('move_top'),
    id: z.number().int(),
  }),
  z.object({
    action: z.literal('user_role'),
    id: z.string(),
    role: z.enum(['OWNER', 'MANAGER', 'STAFF', 'THERAPIST']),
  }),
]);

export async function PATCH(req: Request) {
  const auth = await requireRole(['OWNER', 'MANAGER', 'STAFF']);
  if ('error' in auth) return auth.error;
  const branchId = (await resolveBranchId(req, auth.session.user))!;
  const parsed = patchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'คำสั่งไม่ถูกต้อง' }, { status: 400 });
  const d = parsed.data;

  if (d.action === 'therapist_status') {
    const t = await prisma.therapist.update({ where: { id: d.id }, data: { status: d.status } });
    return NextResponse.json(t);
  }
  if (d.action === 'rotate_queue') {
    const maxOrder = await prisma.therapist.aggregate({ where: { branchId }, _max: { queueOrder: true } });
    const t = await prisma.therapist.update({
      where: { id: d.id },
      data: { queueOrder: (maxOrder._max.queueOrder ?? 0) + 1 },
    });
    return NextResponse.json(t);
  }
  if (d.action === 'move_top') {
    const minOrder = await prisma.therapist.aggregate({ where: { branchId }, _min: { queueOrder: true } });
    const t = await prisma.therapist.update({
      where: { id: d.id },
      data: { queueOrder: (minOrder._min.queueOrder ?? 1) - 1 },
    });
    return NextResponse.json(t);
  }
  if (d.action === 'user_role') {
    if (auth.session.user.role !== 'OWNER')
      return NextResponse.json({ error: 'เฉพาะเจ้าของร้านเท่านั้นที่เปลี่ยนสิทธิ์ผู้ใช้ได้' }, { status: 403 });
    const u = await prisma.user.update({
      where: { id: d.id },
      data: { role: d.role, branchId: d.role === 'OWNER' ? null : branchId },
      select: { id: true, email: true, name: true, role: true, branchId: true, therapistId: true },
    });
    return NextResponse.json(u);
  }
}
