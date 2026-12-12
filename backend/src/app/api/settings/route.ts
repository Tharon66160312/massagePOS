import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireRole(['OWNER', 'MANAGER', 'STAFF']);
  if ('error' in auth) return auth.error;
  const setting = await prisma.shopSetting.upsert({
    where: { id: 1 },
    update: {},
    create: {},
  });
  return NextResponse.json(setting);
}

const body = z.object({
  shopName: z.string().min(1).max(160),
  branchCode: z.string().min(1).max(20),
  taxId: z.string().min(10).max(20),
  address: z.string().min(1).max(300),
  phone: z.string().max(40),
  vatEnabled: z.boolean(),
  vatIncluded: z.boolean(),
  vatRate: z.number().int().min(0).max(30),
});

export async function PATCH(req: Request) {
  const auth = await requireRole(['OWNER', 'MANAGER']);
  if ('error' in auth) return auth.error;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'ข้อมูลตั้งค่าร้านไม่ถูกต้อง' }, { status: 400 });
  const updated = await prisma.shopSetting.upsert({
    where: { id: 1 },
    update: parsed.data,
    create: { id: 1, ...parsed.data },
  });
  return NextResponse.json(updated);
}
