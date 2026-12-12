import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

/** Get full bill details + branch & shop tax settings for the 80mm / Full A4 Tax Invoice page. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const auth = await requireRole(['OWNER', 'MANAGER', 'STAFF']);
  if ('error' in auth) return auth.error;
  const [bill, shop] = await Promise.all([
    prisma.bill.findUnique({
      where: { id: Number(params.id) },
      include: {
        branch: true,
        customer: true,
        voucher: true,
        payments: true,
        items: {
          include: {
            service: { select: { name: true } },
            therapist: { select: { name: true } },
            customerPackage: { include: { plan: { select: { name: true, quotaType: true } } } },
          },
        },
      },
    }),
    prisma.shopSetting.upsert({ where: { id: 1 }, update: {}, create: {} }),
  ]);
  if (!bill) return NextResponse.json({ error: 'ไม่พบบิล' }, { status: 404 });
  return NextResponse.json({
    ...bill,
    shop: {
      ...shop,
      shopName: `${shop.shopName} (${bill.branch.name})`,
      branchCode: bill.branch.branchCode || shop.branchCode,
      address: bill.branch.address || shop.address,
      phone: bill.branch.phone || shop.phone,
    },
  });
}

const taxBody = z.object({
  taxBuyerName: z.string().max(160).nullable().optional(),
  taxBuyerId: z.string().max(30).nullable().optional(),
  taxBuyerAddress: z.string().max(300).nullable().optional(),
});

/** Save buyer tax invoice details on an existing bill for full tax invoice printing. */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireRole(['OWNER', 'MANAGER', 'STAFF']);
  if ('error' in auth) return auth.error;
  const parsed = taxBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'ข้อมูลผู้เสียภาษีไม่ถูกต้อง' }, { status: 400 });
  const updated = await prisma.bill.update({
    where: { id: Number(params.id) },
    data: parsed.data,
  });
  return NextResponse.json(updated);
}
