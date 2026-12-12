import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireRole, resolveBranchId } from '@/lib/rbac';
import { bangkokMonthRange } from '@/lib/board';

export const dynamic = 'force-dynamic';

/**
 * Monthly Cost, Profit, Utilities, Materials & Wages API (OWNER & MANAGER).
 * Combines live POS revenue/commissions/stock usage with saved MonthlyExpense records.
 */
export async function GET(req: Request) {
  const auth = await requireRole(['OWNER', 'MANAGER']);
  if ('error' in auth) return auth.error;
  const branchId = await resolveBranchId(req, auth.session.user, { allowAll: true });
  const sp = new URL(req.url).searchParams;
  const { month, start, end } = bangkokMonthRange(sp.get('month') ?? undefined);

  const [bills, soldPackages, stockOut, expenses, services, inventory, branch] = await Promise.all([
    prisma.bill.findMany({
      where: {
        status: 'PAID',
        ...(branchId ? { branchId } : {}),
        createdAt: { gte: start, lt: end },
      },
      include: { items: { select: { commission: true, price: true, minutes: true } } },
    }),
    prisma.customerPackage.findMany({
      where: { createdAt: { gte: start, lt: end } },
      include: { plan: { select: { price: true } } },
    }),
    prisma.stockMovement.findMany({
      where: {
        type: { in: ['SALE', 'ISSUE'] },
        createdAt: { gte: start, lt: end },
        ...(branchId ? { item: { branchId } } : {}),
      },
      include: { item: { select: { id: true, name: true, unit: true, cost: true, kind: true } } },
    }),
    prisma.monthlyExpense.findMany({
      where: { month, ...(branchId ? { branchId } : {}) },
    }),
    prisma.service.findMany({
      where: { active: true },
      orderBy: { id: 'asc' },
    }),
    prisma.inventoryItem.findMany({
      where: { active: true, ...(branchId ? { branchId } : {}) },
      orderBy: [{ kind: 'asc' }, { id: 'asc' }],
    }),
    branchId ? prisma.branch.findUnique({ where: { id: branchId }, select: { id: true, name: true, code: true } }) : null,
  ]);

  const billRevenue = bills.reduce((n, b) => n + b.total, 0);
  const packageRevenue = soldPackages.reduce((n, p) => n + p.plan.price, 0);
  const therapistCommissions = bills.reduce((n, b) => n + b.items.reduce((s, i) => s + i.commission, 0), 0);
  const totalSessions = bills.reduce((n, b) => n + b.items.filter((i) => i.minutes > 0).length, 0);

  // Sum real material cost from stock issues + retail COGS
  const matUsageMap = new Map<string, { name: string; unit: string; qty: number; unitCost: number; totalCost: number }>();
  let stockMaterialCost = 0;
  for (const mv of stockOut) {
    const qty = Math.abs(mv.delta);
    const cost = qty * mv.item.cost;
    stockMaterialCost += cost;
    const key = mv.item.name;
    const cur = matUsageMap.get(key) ?? { name: mv.item.name, unit: mv.item.unit, qty: 0, unitCost: mv.item.cost, totalCost: 0 };
    cur.qty += qty;
    cur.totalCost += cost;
    matUsageMap.set(key, cur);
  }

  // Merge or return single branch MonthlyExpense
  const expense =
    expenses.length === 1 && branchId
      ? expenses[0]
      : {
          branchId: branchId ?? 0,
          month,
          waterUnits: expenses.reduce((n, e) => n + e.waterUnits, 0),
          waterRate: expenses[0]?.waterRate ?? 18,
          waterCost: expenses.reduce((n, e) => n + e.waterCost, 0),
          electricUnits: expenses.reduce((n, e) => n + e.electricUnits, 0),
          electricRate: expenses[0]?.electricRate ?? 5.5,
          electricCost: expenses.reduce((n, e) => n + e.electricCost, 0),
          staffWages: expenses.reduce((n, e) => n + e.staffWages, 0),
          materialExtra: expenses.reduce((n, e) => n + e.materialExtra, 0),
          rentCost: expenses.reduce((n, e) => n + e.rentCost, 0),
          otherCost: expenses.reduce((n, e) => n + e.otherCost, 0),
          note: expenses.length === 1 ? expenses[0].note : '',
        };

  return NextResponse.json({
    month,
    isAllBranches: !branchId,
    branchName: branch?.name ?? 'ภาพรวมทุกสาขา',
    pos: {
      billsCount: bills.length,
      totalSessions,
      billRevenue,
      packageRevenue,
      therapistCommissions,
      stockMaterialCost,
      materialUsage: [...matUsageMap.values()].sort((a, b) => b.totalCost - a.totalCost),
    },
    expense,
    services,
    inventory,
  });
}

const putBody = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  waterUnits: z.number().min(0).default(0),
  waterRate: z.number().min(0).default(18),
  waterCost: z.number().int().min(0),
  electricUnits: z.number().min(0).default(0),
  electricRate: z.number().min(0).default(5.5),
  electricCost: z.number().int().min(0),
  staffWages: z.number().int().min(0),
  materialExtra: z.number().int().min(0),
  rentCost: z.number().int().min(0),
  otherCost: z.number().int().min(0),
  note: z.string().max(400).nullable().optional(),
});

/** Save / update monthly operating expenses for the active branch. */
export async function PUT(req: Request) {
  const auth = await requireRole(['OWNER', 'MANAGER']);
  if ('error' in auth) return auth.error;
  const branchId = await resolveBranchId(req, auth.session.user);
  if (!branchId) return NextResponse.json({ error: 'กรุณาเลือกสาขาที่ต้องการบันทึกงบ' }, { status: 400 });

  const parsed = putBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'ข้อมูลค่าใช้จ่ายไม่ถูกต้อง' }, { status: 400 });
  const { month, ...data } = parsed.data;

  const saved = await prisma.monthlyExpense.upsert({
    where: { branchId_month: { branchId, month } },
    update: data,
    create: { branchId, month, ...data },
  });
  return NextResponse.json(saved);
}
