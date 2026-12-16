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

const patchBody = z.object({
  action: z.enum(['VOID']).optional(),
  taxBuyerName: z.string().max(160).nullable().optional(),
  taxBuyerId: z.string().max(30).nullable().optional(),
  taxBuyerAddress: z.string().max(300).nullable().optional(),
});

/** Save buyer tax invoice details OR Void/Cancel a bill (OWNER/MANAGER only) with automatic quota/voucher/stock reversal. */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const auth = await requireRole(['OWNER', 'MANAGER', 'STAFF']);
  if ('error' in auth) return auth.error;
  const parsed = patchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'ข้อมูลไม่ถูกต้อง' }, { status: 400 });

  const billId = Number(params.id);
  const existing = await prisma.bill.findUnique({
    where: { id: billId },
    include: { items: true },
  });
  if (!existing) return NextResponse.json({ error: 'ไม่พบบิล' }, { status: 404 });

  if (parsed.data.action === 'VOID') {
    if (auth.session.user.role !== 'OWNER' && auth.session.user.role !== 'MANAGER') {
      return NextResponse.json({ error: 'เฉพาะเจ้าของร้านหรือผู้จัดการเท่านั้นที่ยกเลิกบิลได้' }, { status: 403 });
    }
    if (auth.session.user.role !== 'OWNER' && existing.branchId !== auth.session.user.branchId) {
      return NextResponse.json({ error: 'ไม่มีสิทธิ์ยกเลิกบิลของสาขาอื่น' }, { status: 403 });
    }
    if (existing.status === 'CANCELLED') {
      return NextResponse.json({ error: 'บิลนี้ถูกยกเลิกไปแล้ว' }, { status: 400 });
    }

    const voided = await prisma.$transaction(async (tx) => {
      if (existing.status === 'PAID') {
        for (const it of existing.items) {
          if (it.customerPackageId && it.quotaUsed > 0) {
            await tx.customerPackage.update({
              where: { id: it.customerPackageId },
              data: { remainingQuota: { increment: it.quotaUsed } },
            });
          }
          const inv = await tx.inventoryItem.findFirst({
            where: { branchId: existing.branchId, serviceId: it.serviceId },
          });
          if (inv) {
            await tx.inventoryItem.update({
              where: { id: inv.id },
              data: { stock: { increment: 1 } },
            });
            await tx.stockMovement.create({
              data: {
                itemId: inv.id,
                type: 'ADJUST',
                delta: 1,
                note: `คืนสต็อกจากการยกเลิกบิล (${existing.billNo})`,
              },
            });
          }
        }
        if (existing.voucherId && existing.voucherAmount > 0) {
          await tx.voucher.update({
            where: { id: existing.voucherId },
            data: { remainingValue: { increment: existing.voucherAmount } },
          });
        }
      }
      return tx.bill.update({
        where: { id: billId },
        data: { status: 'CANCELLED' },
      });
    });
    return NextResponse.json(voided);
  }

  const { action: _ignored, ...taxData } = parsed.data;
  const updated = await prisma.bill.update({
    where: { id: billId },
    data: taxData,
  });
  return NextResponse.json(updated);
}
