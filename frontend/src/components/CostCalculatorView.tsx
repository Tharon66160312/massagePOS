'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { baht } from '@/lib/money';
import { useBranch } from './BranchProvider';

type FinanceService = {
  id: number;
  name: string;
  minutes: number;
  price: number;
  category: string;
  commissionType: 'PERCENT' | 'FIXED';
  commissionValue: number;
};

type FinanceInventory = {
  id: number;
  sku: string;
  name: string;
  kind: 'RETAIL' | 'CONSUMABLE';
  unit: string;
  cost: number;
};

type ExpenseData = {
  waterUnits: number;
  waterRate: number;
  waterCost: number;
  electricUnits: number;
  electricRate: number;
  electricCost: number;
  staffWages: number;
  materialExtra: number;
  rentCost: number;
  otherCost: number;
  note: string | null;
};

type FinanceResponse = {
  month: string;
  isAllBranches: boolean;
  branchName: string;
  pos: {
    billsCount: number;
    totalSessions: number;
    billRevenue: number;
    packageRevenue: number;
    therapistCommissions: number;
    stockMaterialCost: number;
    materialUsage: { name: string; unit: string; qty: number; unitCost: number; totalCost: number }[];
  };
  expense: ExpenseData;
  services: FinanceService[];
  inventory: FinanceInventory[];
};

type BomRow = { id: number; name: string; qty: number; unit: string; unitCost: number };

const currentMonth = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 7);
let bomUid = 1;

const defaultBomFor = (svc?: FinanceService): BomRow[] => {
  const base: BomRow[] = [
    { id: bomUid++, name: 'ค่าซักผ้าเช็ดตัวและชุดนวด', qty: 1, unit: 'ชุด', unitCost: 25 },
    { id: bomUid++, name: 'ชาสมุนไพรรับรองลูกค้า', qty: 1, unit: 'แก้ว', unitCost: 8 },
  ];
  if (!svc) return base;
  if (svc.name.includes('อโรมา') || svc.name.includes('น้ำมัน')) {
    return [{ id: bomUid++, name: 'น้ำมันอโรมาเกรดสปา (30 ml)', qty: 30, unit: 'ml', unitCost: 0.45 }, ...base];
  }
  if (svc.name.includes('ประคบ')) {
    return [{ id: bomUid++, name: 'ลูกประคบสมุนไพรสด', qty: 1, unit: 'ลูก', unitCost: 45 }, ...base];
  }
  return [{ id: bomUid++, name: 'ยาหม่อง / บาล์มคลายเส้น', qty: 1, unit: 'ครั้ง', unitCost: 12 }, ...base];
};

export function CostCalculatorView() {
  const { activeBranchId, activeBranch, canSwitchBranch } = useBranch();
  const [tab, setTab] = useState<'monthly' | 'course'>('monthly');
  const [scope, setScope] = useState<'branch' | 'all'>('branch');
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState<FinanceResponse | null>(null);
  const [toast, setToast] = useState('');
  const [saving, setSaving] = useState(false);

  // Tab 1 editable monthly expenses + What-If revenue simulator
  const [exp, setExp] = useState<ExpenseData>({
    waterUnits: 0,
    waterRate: 18,
    waterCost: 0,
    electricUnits: 0,
    electricRate: 5.5,
    electricCost: 0,
    staffWages: 0,
    materialExtra: 0,
    rentCost: 0,
    otherCost: 0,
    note: '',
  });
  const [simRevenue, setSimRevenue] = useState('');
  const [simCommissionPct, setSimCommissionPct] = useState('40');

  // Tab 2 Per-Course BOM & Margin Simulator state
  const [courseId, setCourseId] = useState<number>(0);
  const [courseName, setCourseName] = useState('นวดอโรมา');
  const [coursePrice, setCoursePrice] = useState(650);
  const [courseMinutes, setCourseMinutes] = useState(60);
  const [commType, setCommType] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [commVal, setCommVal] = useState(40);
  const [elecPerHour, setElecPerHour] = useState(22); // air-con + lighting per room hour
  const [waterPerSession, setWaterPerSession] = useState(8); // shower / warm towel / water
  const [bom, setBom] = useState<BomRow[]>(() => defaultBomFor());
  const [dailyVolume, setDailyVolume] = useState(8);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(''), 3200);
  };

  const load = useCallback(async () => {
    const branchParam = canSwitchBranch && scope === 'all' ? '&branchId=all' : activeBranchId ? `&branchId=${activeBranchId}` : '';
    const res = await fetch(`/api/finance?month=${month}${branchParam}`);
    if (!res.ok) return;
    const d: FinanceResponse = await res.json();
    setData(d);
    setExp({
      waterUnits: d.expense.waterUnits ?? 0,
      waterRate: d.expense.waterRate ?? 18,
      waterCost: d.expense.waterCost ?? 0,
      electricUnits: d.expense.electricUnits ?? 0,
      electricRate: d.expense.electricRate ?? 5.5,
      electricCost: d.expense.electricCost ?? 0,
      staffWages: d.expense.staffWages ?? 0,
      materialExtra: d.expense.materialExtra ?? 0,
      rentCost: d.expense.rentCost ?? 0,
      otherCost: d.expense.otherCost ?? 0,
      note: d.expense.note ?? '',
    });
    if (d.services.length > 0 && courseId === 0) {
      const first = d.services.find((s) => s.minutes > 0) ?? d.services[0];
      setCourseId(first.id);
      setCourseName(first.name);
      setCoursePrice(first.price);
      setCourseMinutes(first.minutes || 60);
      setCommType(first.commissionType);
      setCommVal(first.commissionValue);
      setBom(defaultBomFor(first));
    }
  }, [month, scope, activeBranchId, canSwitchBranch, courseId]);

  useEffect(() => {
    load();
  }, [load]);

  // --- Tab 1 Calculations ---
  const actualRevenue = (data?.pos.billRevenue ?? 0) + (data?.pos.packageRevenue ?? 0);
  const extraSimRev = Number(simRevenue) || 0;
  const totalRevenue = actualRevenue + extraSimRev;

  const extraSimComm = Math.round((extraSimRev * (Number(simCommissionPct) || 0)) / 100);
  const totalLabor = (data?.pos.therapistCommissions ?? 0) + extraSimComm + exp.staffWages;
  const totalMaterials = (data?.pos.stockMaterialCost ?? 0) + exp.materialExtra;
  const totalUtilities = exp.waterCost + exp.electricCost;
  const totalFixedOther = exp.rentCost + exp.otherCost;
  const totalCost = totalLabor + totalMaterials + totalUtilities + totalFixedOther;
  const netProfit = totalRevenue - totalCost;
  const netMarginPct = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

  // Break-even estimate (assuming avg contribution margin after therapist commission & materials ~ 55%)
  const fixedMonthlyPool = exp.staffWages + totalUtilities + totalFixedOther + exp.materialExtra;
  const avgContribRatio = Math.max(0.1, 1 - (Number(simCommissionPct) || 40) / 100 - 0.06);
  const breakEvenRevenue = Math.ceil(fixedMonthlyPool / avgContribRatio);
  const remainingToBreakEven = Math.max(0, breakEvenRevenue - totalRevenue);

  const pctOf = (v: number, denom: number) => (denom > 0 ? Math.min(100, Math.max(0, (v / denom) * 100)) : 0);
  const barBase = Math.max(totalRevenue, totalCost, 1);

  async function saveMonthlyExpense() {
    if (scope === 'all' && canSwitchBranch) {
      return flash('กรุณาสลับเป็น "เฉพาะสาขานี้" ก่อนบันทึกงบประจำเดือน');
    }
    setSaving(true);
    const qs = activeBranchId ? `?branchId=${activeBranchId}` : '';
    const res = await fetch(`/api/finance${qs}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        month,
        waterUnits: Number(exp.waterUnits) || 0,
        waterRate: Number(exp.waterRate) || 0,
        waterCost: Math.round(Number(exp.waterCost) || 0),
        electricUnits: Number(exp.electricUnits) || 0,
        electricRate: Number(exp.electricRate) || 0,
        electricCost: Math.round(Number(exp.electricCost) || 0),
        staffWages: Math.round(Number(exp.staffWages) || 0),
        materialExtra: Math.round(Number(exp.materialExtra) || 0),
        rentCost: Math.round(Number(exp.rentCost) || 0),
        otherCost: Math.round(Number(exp.otherCost) || 0),
        note: exp.note || null,
      }),
    });
    setSaving(false);
    if (!res.ok) return flash('บันทึกงบไม่สำเร็จ');
    flash(`บันทึกงบเดือน ${month} เรียบร้อยแล้ว`);
    load();
  }

  // --- Tab 2 Per-Course Calculations ---
  const selectCourse = (id: number) => {
    setCourseId(id);
    const svc = data?.services.find((s) => s.id === id);
    if (!svc) return;
    setCourseName(svc.name);
    setCoursePrice(svc.price);
    setCourseMinutes(svc.minutes || 60);
    setCommType(svc.commissionType);
    setCommVal(svc.commissionValue);
    setBom(defaultBomFor(svc));
  };

  const courseBomCost = useMemo(() => bom.reduce((n, r) => n + r.qty * r.unitCost, 0), [bom]);
  const courseLaborCost = commType === 'PERCENT' ? Math.round((coursePrice * commVal) / 100) : commVal;
  const courseUtilityCost = Number(((courseMinutes / 60) * elecPerHour + waterPerSession).toFixed(2));
  const courseTotalCost = Number((courseBomCost + courseLaborCost + courseUtilityCost).toFixed(2));
  const courseProfit = Number((coursePrice - courseTotalCost).toFixed(2));
  const courseMargin = coursePrice > 0 ? (courseProfit / coursePrice) * 100 : 0;

  // Target price formula: if commission is PERCENT, P - (P * commPct) - nonLabor = P * targetMargin
  const recommendedPrice = (targetMarginPct: number) => {
    const nonLabor = courseBomCost + courseUtilityCost;
    if (commType === 'PERCENT') {
      const denom = 1 - commVal / 100 - targetMarginPct / 100;
      if (denom <= 0.05) return null;
      return Math.ceil(nonLabor / denom / 10) * 10;
    }
    const denom = 1 - targetMarginPct / 100;
    return Math.ceil((nonLabor + commVal) / denom / 10) * 10;
  };

  const num = (v: string) => Math.max(0, Number(v) || 0);

  return (
    <main className="workspace">
      <header className="workspace__head">
        <div>
          <h1>คำนวณต้นทุนและกำไร · {data?.branchName ?? activeBranch?.name ?? ''}</h1>
          <p>คำนวณค่าน้ำ ค่าไฟ ค่าแรงหมอนวด/พนักงาน ต้นทุนวัตถุดิบ กำไรสุทธิ และจุดคุ้มทุน</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button className={`chip ${tab === 'monthly' ? 'is-active' : ''}`} onClick={() => setTab('monthly')}>
            งบต้นทุน-กำไรรายเดือน
          </button>
          <button className={`chip ${tab === 'course' ? 'is-active' : ''}`} onClick={() => setTab('course')}>
            คำนวณต้นทุนต่อคอร์ส & วัตถุดิบ
          </button>
          {tab === 'monthly' && (
            <>
              {canSwitchBranch && (
                <>
                  <button className={`chip ${scope === 'branch' ? 'is-active' : ''}`} onClick={() => setScope('branch')}>
                    เฉพาะ {activeBranch?.name ?? 'สาขานี้'}
                  </button>
                  <button className={`chip ${scope === 'all' ? 'is-active' : ''}`} onClick={() => setScope('all')}>
                    รวมทุกสาขา
                  </button>
                </>
              )}
              <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-40" />
              <Button variant="outline" onClick={() => window.print()}>
                พิมพ์งบ
              </Button>
            </>
          )}
        </div>
      </header>

      {tab === 'monthly' ? (
        <div className="mt-6 space-y-5">
          {/* 4 Top KPI Summary Cards */}
          <div className="grid grid-cols-4 gap-3">
            <Card className="bg-white">
              <CardContent className="pt-4">
                <div className="text-xs text-muted-foreground">รายรับรวม (จริง + จำลอง)</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-ink">{baht(totalRevenue, false)}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  จาก POS จริง {baht(actualRevenue, false)} ({data?.pos.billsCount ?? 0} บิล)
                </div>
              </CardContent>
            </Card>
            <Card className="bg-white">
              <CardContent className="pt-4">
                <div className="text-xs text-muted-foreground">ต้นทุนและค่าใช้จ่ายรวม</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-ink">{baht(totalCost, false)}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  ค่าแรง {baht(totalLabor, false)} · น้ำ/ไฟ {baht(totalUtilities, false)}
                </div>
              </CardContent>
            </Card>
            <Card className={netProfit >= 0 ? 'border-primary bg-[#f3f7ef]' : 'border-[#c0392b] bg-[#fdf2f0]'}>
              <CardContent className="pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">กำไรสุทธิ (Net Profit)</span>
                  <Badge variant={netProfit >= 0 ? 'success' : 'danger'}>
                    {netMarginPct >= 0 ? '+' : ''}
                    {netMarginPct.toFixed(1)}%
                  </Badge>
                </div>
                <div
                  className="mt-1 text-2xl font-semibold tabular-nums"
                  style={{ color: netProfit >= 0 ? 'var(--primary)' : '#9a2f22' }}
                >
                  {netProfit >= 0 ? '+' : ''}
                  {baht(netProfit, false)}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {netProfit >= 0 ? 'สถานะ: มีกำไรสุทธิ' : 'สถานะ: ยังไม่คุ้มทุนเดือนนี้'}
                </div>
              </CardContent>
            </Card>
            <Card className="bg-white">
              <CardContent className="pt-4">
                <div className="text-xs text-muted-foreground">จุดคุ้มทุนเดือนนี้ (Break-even)</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums text-primary">{baht(breakEvenRevenue, false)}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {remainingToBreakEven === 0
                    ? 'ทะลุจุดคุ้มทุนแล้ว'
                    : `ต้องขายเพิ่มอีก ${baht(remainingToBreakEven, false)}`}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_400px]">
            {/* Left Column: Expense & Cost Inputs */}
            <div className="space-y-4">
              {/* 1. Water & Electricity */}
              <Card className="bg-white">
                <CardHeader>
                  <CardTitle>1. ค่าน้ำประปา และ ค่าไฟฟ้า (Utilities)</CardTitle>
                  <Badge variant="info">รวม {baht(totalUtilities, false)}</Badge>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="grid grid-cols-3 gap-3 rounded-lg bg-secondary p-3">
                    <label className="space-y-1">
                      <span className="text-xs text-muted-foreground">หน่วยน้ำที่ใช้ (ลบ.ม.)</span>
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        disabled={scope === 'all'}
                        value={exp.waterUnits}
                        onChange={(e) => {
                          const u = num(e.target.value);
                          setExp({ ...exp, waterUnits: u, waterCost: Math.round(u * exp.waterRate) });
                        }}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs text-muted-foreground">อัตราค่าน้ำ (฿/หน่วย)</span>
                      <Input
                        type="number"
                        min={0}
                        step="0.5"
                        disabled={scope === 'all'}
                        value={exp.waterRate}
                        onChange={(e) => {
                          const r = num(e.target.value);
                          setExp({ ...exp, waterRate: r, waterCost: Math.round(exp.waterUnits * r) });
                        }}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs font-semibold text-primary">ค่าน้ำรวม (บาท)</span>
                      <Input
                        type="number"
                        min={0}
                        disabled={scope === 'all'}
                        value={exp.waterCost}
                        onChange={(e) => setExp({ ...exp, waterCost: Math.round(num(e.target.value)) })}
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-3 rounded-lg bg-secondary p-3">
                    <label className="space-y-1">
                      <span className="text-xs text-muted-foreground">หน่วยไฟที่ใช้ (kWh)</span>
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        disabled={scope === 'all'}
                        value={exp.electricUnits}
                        onChange={(e) => {
                          const u = num(e.target.value);
                          setExp({ ...exp, electricUnits: u, electricCost: Math.round(u * exp.electricRate) });
                        }}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs text-muted-foreground">อัตราค่าไฟ (฿/หน่วย)</span>
                      <Input
                        type="number"
                        min={0}
                        step="0.1"
                        disabled={scope === 'all'}
                        value={exp.electricRate}
                        onChange={(e) => {
                          const r = num(e.target.value);
                          setExp({ ...exp, electricRate: r, electricCost: Math.round(exp.electricUnits * r) });
                        }}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs font-semibold text-primary">ค่าไฟรวม (บาท)</span>
                      <Input
                        type="number"
                        min={0}
                        disabled={scope === 'all'}
                        value={exp.electricCost}
                        onChange={(e) => setExp({ ...exp, electricCost: Math.round(num(e.target.value)) })}
                      />
                    </label>
                  </div>
                </CardContent>
              </Card>

              {/* 2. Labor & Wages */}
              <Card className="bg-white">
                <CardHeader>
                  <CardTitle>2. ต้นทุนค่าแรงและค่ามือหมอนวด (Labor & Wages)</CardTitle>
                  <Badge variant="warning">รวม {baht(totalLabor, false)}</Badge>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-lg bg-secondary p-3">
                    <div className="text-xs text-muted-foreground">ค่ามือหมอนวดจริงจาก POS เดือนนี้</div>
                    <div className="mt-1 text-lg font-semibold tabular-nums text-ink">
                      {baht(data?.pos.therapistCommissions ?? 0, false)}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      จาก {data?.pos.totalSessions ?? 0} รอบบริการ (+จำลอง {baht(extraSimComm, false)})
                    </div>
                  </div>
                  <label className="space-y-1 rounded-lg bg-secondary p-3">
                    <span className="text-xs font-medium text-ink">เงินเดือนพนักงานประจำ / OT / ประกันสังคม (฿)</span>
                    <Input
                      type="number"
                      min={0}
                      disabled={scope === 'all'}
                      value={exp.staffWages}
                      onChange={(e) => setExp({ ...exp, staffWages: Math.round(num(e.target.value)) })}
                    />
                  </label>
                </CardContent>
              </Card>

              {/* 3. Raw Materials & Consumables */}
              <Card className="bg-white">
                <CardHeader>
                  <CardTitle>3. ต้นทุนวัตถุดิบและวัสดุสิ้นเปลือง (Materials)</CardTitle>
                  <Badge variant="default">รวม {baht(totalMaterials, false)}</Badge>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg bg-secondary p-3">
                      <div className="text-xs text-muted-foreground">เบิกและตัดขายจริงจากคลังสต็อกเดือนนี้</div>
                      <div className="mt-1 text-lg font-semibold tabular-nums text-ink">
                        {baht(data?.pos.stockMaterialCost ?? 0, false)}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        คำนวณอัตโนมัติจากหน้าสต็อก (/inventory)
                      </div>
                    </div>
                    <label className="space-y-1 rounded-lg bg-secondary p-3">
                      <span className="text-xs font-medium text-ink">ค่าวัตถุดิบเพิ่ม / ซักผ้าเช็ดตัว / ชุดนวด (฿)</span>
                      <Input
                        type="number"
                        min={0}
                        disabled={scope === 'all'}
                        value={exp.materialExtra}
                        onChange={(e) => setExp({ ...exp, materialExtra: Math.round(num(e.target.value)) })}
                      />
                    </label>
                  </div>
                  {data && data.pos.materialUsage.length > 0 && (
                    <div className="rounded-lg border border-line p-2.5 text-xs">
                      <div className="mb-1.5 font-medium text-muted-foreground">รายการที่เบิก/ขายจริงจากคลังในเดือน {month}:</div>
                      {data.pos.materialUsage.map((m) => (
                        <div key={m.name} className="flex justify-between py-0.5 tabular-nums">
                          <span>
                            {m.name} ({m.qty} {m.unit} × {baht(m.unitCost, false)})
                          </span>
                          <span className="font-medium">{baht(m.totalCost, false)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* 4. Rent & Other Fixed Overhead */}
              <Card className="bg-white">
                <CardHeader>
                  <CardTitle>4. ค่าเช่าร้านและค่าใช้จ่ายอื่นๆ (Overhead)</CardTitle>
                  <Badge variant="muted">รวม {baht(totalFixedOther, false)}</Badge>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-xs font-medium">ค่าเช่าสถานที่ / อาคาร (฿)</span>
                      <Input
                        type="number"
                        min={0}
                        disabled={scope === 'all'}
                        value={exp.rentCost}
                        onChange={(e) => setExp({ ...exp, rentCost: Math.round(num(e.target.value)) })}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs font-medium">ค่าใช้จ่ายอื่นๆ (เน็ต, การตลาด, ซ่อมบำรุง) (฿)</span>
                      <Input
                        type="number"
                        min={0}
                        disabled={scope === 'all'}
                        value={exp.otherCost}
                        onChange={(e) => setExp({ ...exp, otherCost: Math.round(num(e.target.value)) })}
                      />
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium">หมายเหตุงบประจำเดือน</span>
                    <Input
                      disabled={scope === 'all'}
                      placeholder="เช่น ค่าล้างแอร์ 3 เครื่อง, ซื้อน้ำมันนวดเพิ่ม"
                      value={exp.note ?? ''}
                      onChange={(e) => setExp({ ...exp, note: e.target.value })}
                    />
                  </label>
                  <div className="flex items-center justify-between pt-1 print:hidden">
                    <span className="text-xs text-muted-foreground">
                      {scope === 'all' ? 'โหมดรวมทุกสาขาดูได้อย่างเดียว หากต้องการแก้ไขให้เลือกทีละสาขา' : `บันทึกแยกตาม ${activeBranch?.name ?? 'สาขา'} เดือน ${month}`}
                    </span>
                    <Button disabled={saving || scope === 'all'} onClick={saveMonthlyExpense}>
                      {saving ? 'กำลังบันทึก…' : 'บันทึกงบเดือนนี้'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Right Column: Live P&L Breakdown & What-If Simulator */}
            <div className="space-y-4">
              <Card className="bg-white">
                <CardHeader>
                  <CardTitle>สรุปสัดส่วนต้นทุนและกำไร (P&L)</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  {/* Stacked Proportion Bar */}
                  <div>
                    <div className="flex h-4 w-full overflow-hidden rounded-full bg-muted">
                      <div style={{ width: `${pctOf(totalLabor, barBase)}%`, background: '#d97706' }} title="ค่าแรง" />
                      <div style={{ width: `${pctOf(totalMaterials, barBase)}%`, background: '#0ea5e9' }} title="วัตถุดิบ" />
                      <div style={{ width: `${pctOf(totalUtilities, barBase)}%`, background: '#6366f1' }} title="น้ำ/ไฟ" />
                      <div style={{ width: `${pctOf(totalFixedOther, barBase)}%`, background: '#64748b' }} title="ค่าเช่า/อื่นๆ" />
                      {netProfit > 0 && (
                        <div style={{ width: `${pctOf(netProfit, barBase)}%`, background: '#285C48' }} title="กำไรสุทธิ" />
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-[#d97706]" />ค่าแรง</span>
                      <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-[#0ea5e9]" />วัตถุดิบ</span>
                      <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-[#6366f1]" />น้ำ/ไฟ</span>
                      <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-[#64748b]" />ค่าเช่า/อื่นๆ</span>
                      <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-[#285C48]" />กำไรสุทธิ</span>
                    </div>
                  </div>

                  <table className="w-full text-sm">
                    <tbody>
                      <tr className="border-b border-line font-semibold">
                        <td className="py-2">รายรับรวมทั้งหมด</td>
                        <td className="text-right tabular-nums">{baht(totalRevenue)}</td>
                      </tr>
                      <tr className="border-b border-line">
                        <td className="py-2 text-muted-foreground">หัก ค่าแรงและค่ามือหมอนวด</td>
                        <td className="text-right tabular-nums text-[#b45309]">-{baht(totalLabor)}</td>
                      </tr>
                      <tr className="border-b border-line">
                        <td className="py-2 text-muted-foreground">หัก ต้นทุนวัตถุดิบและของใช้</td>
                        <td className="text-right tabular-nums">-{baht(totalMaterials)}</td>
                      </tr>
                      <tr className="border-b border-line">
                        <td className="py-2 text-muted-foreground">หัก ค่าน้ำ ({baht(exp.waterCost, false)}) + ค่าไฟ ({baht(exp.electricCost, false)})</td>
                        <td className="text-right tabular-nums">-{baht(totalUtilities)}</td>
                      </tr>
                      <tr className="border-b border-line">
                        <td className="py-2 text-muted-foreground">หัก ค่าเช่าและค่าใช้จ่ายอื่นๆ</td>
                        <td className="text-right tabular-nums">-{baht(totalFixedOther)}</td>
                      </tr>
                      <tr className="text-base font-semibold">
                        <td className="pt-3">กำไรสุทธิคงเหลือ</td>
                        <td
                          className="pt-3 text-right tabular-nums"
                          style={{ color: netProfit >= 0 ? 'var(--primary)' : '#9a2f22' }}
                        >
                          {baht(netProfit)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </CardContent>
              </Card>

              {/* What-If Revenue Simulator */}
              <Card className="bg-surface print:hidden">
                <CardHeader>
                  <CardTitle>จำลองยอดขายเป้าหมาย (What-If)</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p className="text-xs text-muted-foreground">
                    ลองกรอกยอดขายที่คาดว่าจะทำได้เพิ่มในเดือนนี้ ระบบจะหักค่ามือหมอนวดให้อัตโนมัติเพื่อดูแนวโน้มกำไรสุทธิ
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-xs font-medium">ยอดขายจำลองเพิ่ม (฿)</span>
                      <Input
                        type="number"
                        min={0}
                        placeholder="เช่น 180000"
                        value={simRevenue}
                        onChange={(e) => setSimRevenue(e.target.value)}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs font-medium">ค่ามือเฉลี่ย (%)</span>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={simCommissionPct}
                        onChange={(e) => setSimCommissionPct(e.target.value)}
                      />
                    </label>
                  </div>
                  <div className="flex gap-2">
                    {[150000, 200000, 300000].map((v) => (
                      <Button key={v} type="button" size="sm" variant="outline" onClick={() => setSimRevenue(String(v))}>
                        +{(v / 1000).toFixed(0)}k
                      </Button>
                    ))}
                    {simRevenue && (
                      <Button type="button" size="sm" variant="ghost" onClick={() => setSimRevenue('')}>
                        ล้าง
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      ) : (
        /* TAB 2: Per-Course Cost, Material BOM & Pricing Simulator */
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_400px]">
          <div className="space-y-4">
            {/* Course Selector & Labor */}
            <Card className="bg-white">
              <CardHeader>
                <CardTitle>1. ข้อมูลคอร์สบริการ และ ค่าแรงหมอนวด</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="grid grid-cols-3 gap-3">
                  <label className="col-span-2 space-y-1 font-medium">
                    ดึงจากเมนูคอร์สในร้าน
                    <select
                      className="h-10 w-full rounded-md border border-line bg-white px-2"
                      value={courseId}
                      onChange={(e) => selectCourse(Number(e.target.value))}
                    >
                      {(data?.services ?? [])
                        .filter((s) => s.minutes > 0)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.minutes} นาที · {baht(s.price, false)})
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="space-y-1 font-medium">
                    ระยะเวลา (นาที)
                    <Input type="number" min={15} value={courseMinutes} onChange={(e) => setCourseMinutes(num(e.target.value))} />
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <label className="space-y-1 font-medium">
                    ราคาขายต่อคอร์ส (฿)
                    <Input type="number" min={0} value={coursePrice} onChange={(e) => setCoursePrice(num(e.target.value))} />
                  </label>
                  <label className="space-y-1 font-medium">
                    รูปแบบค่าแรงหมอนวด
                    <select
                      className="h-10 w-full rounded-md border border-line bg-white px-2"
                      value={commType}
                      onChange={(e) => setCommType(e.target.value as 'PERCENT' | 'FIXED')}
                    >
                      <option value="PERCENT">เปอร์เซ็นต์ (% ของราคา)</option>
                      <option value="FIXED">เหมาจ่ายบาทคงที่ (฿)</option>
                    </select>
                  </label>
                  <label className="space-y-1 font-medium">
                    ค่ามือ ({commType === 'PERCENT' ? '%' : '฿'})
                    <Input type="number" min={0} value={commVal} onChange={(e) => setCommVal(num(e.target.value))} />
                  </label>
                </div>
              </CardContent>
            </Card>

            {/* Material BOM Table */}
            <Card className="bg-white">
              <CardHeader>
                <CardTitle>2. คำนวณต้นทุนวัตถุดิบต่อ 1 คอร์ส (Material BOM)</CardTitle>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setBom((b) => [...b, { id: bomUid++, name: 'วัตถุดิบใหม่', qty: 1, unit: 'ชิ้น', unitCost: 20 }])}
                >
                  + เพิ่มวัตถุดิบ
                </Button>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr>
                      <th className="pb-2">รายการวัตถุดิบ / ของใช้</th>
                      <th className="w-20 pb-2 text-right">ปริมาณ</th>
                      <th className="w-20 pb-2">หน่วย</th>
                      <th className="w-24 pb-2 text-right">ต้นทุน/หน่วย</th>
                      <th className="w-24 pb-2 text-right">รวม (฿)</th>
                      <th className="w-10" />
                    </tr>
                  </thead>
                  <tbody>
                    {bom.map((row) => (
                      <tr key={row.id} className="border-t border-line">
                        <td className="py-2 pr-2">
                          <Input
                            className="h-8 text-xs"
                            value={row.name}
                            onChange={(e) =>
                              setBom((b) => b.map((x) => (x.id === row.id ? { ...x, name: e.target.value } : x)))
                            }
                          />
                        </td>
                        <td className="pr-2">
                          <Input
                            type="number"
                            min={0}
                            step="any"
                            className="h-8 text-right text-xs"
                            value={row.qty}
                            onChange={(e) =>
                              setBom((b) => b.map((x) => (x.id === row.id ? { ...x, qty: num(e.target.value) } : x)))
                            }
                          />
                        </td>
                        <td className="pr-2">
                          <Input
                            className="h-8 text-xs"
                            value={row.unit}
                            onChange={(e) =>
                              setBom((b) => b.map((x) => (x.id === row.id ? { ...x, unit: e.target.value } : x)))
                            }
                          />
                        </td>
                        <td className="pr-2">
                          <Input
                            type="number"
                            min={0}
                            step="any"
                            className="h-8 text-right text-xs"
                            value={row.unitCost}
                            onChange={(e) =>
                              setBom((b) => b.map((x) => (x.id === row.id ? { ...x, unitCost: num(e.target.value) } : x)))
                            }
                          />
                        </td>
                        <td className="text-right tabular-nums font-medium">{baht(row.qty * row.unitCost)}</td>
                        <td className="text-right">
                          <button
                            className="text-xs text-muted-foreground hover:text-red-700"
                            onClick={() => setBom((b) => b.filter((x) => x.id !== row.id))}
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Quick-pick from real store inventory */}
                {data && data.inventory.length > 0 && (
                  <div className="border-t border-line pt-2.5">
                    <div className="mb-1.5 text-xs text-muted-foreground">กดเพิ่มจากคลังสต็อกของร้าน (ใช้ต้นทุนจริง):</div>
                    <div className="flex flex-wrap gap-1.5">
                      {data.inventory.map((inv) => (
                        <button
                          key={inv.id}
                          type="button"
                          onClick={() =>
                            setBom((b) => [
                              ...b,
                              { id: bomUid++, name: inv.name, qty: 1, unit: inv.unit, unitCost: inv.cost },
                            ])
                          }
                          className="rounded-full border border-line bg-secondary px-2.5 py-1 text-xs hover:border-primary hover:text-primary"
                        >
                          + {inv.name} ({baht(inv.cost, false)}/{inv.unit})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Per-course Utilities */}
            <Card className="bg-white">
              <CardHeader>
                <CardTitle>3. ค่าน้ำและค่าไฟเฉลี่ยต่อ 1 คอร์ส (Utilities Allocation)</CardTitle>
                <Badge variant="info">{baht(courseUtilityCost)}</Badge>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 text-sm">
                <label className="space-y-1">
                  <span className="text-xs font-medium">ค่าไฟแอร์ + แสงสว่างในห้อง (฿ / ชั่วโมง)</span>
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    value={elecPerHour}
                    onChange={(e) => setElecPerHour(num(e.target.value))}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-medium">ค่าน้ำ / น้ำอุ่น / นึ่งลูกประคบ (฿ / ครั้ง)</span>
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    value={waterPerSession}
                    onChange={(e) => setWaterPerSession(num(e.target.value))}
                  />
                </label>
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Live Per-Course Margin & Recommendations */}
          <div className="space-y-4">
            <Card className="bg-white">
              <CardHeader>
                <CardTitle>ผลวิเคราะห์กำไรต่อ 1 คอร์ส</CardTitle>
                <Badge variant={courseMargin >= 40 ? 'success' : courseMargin >= 20 ? 'warning' : 'danger'}>
                  Margin {courseMargin.toFixed(1)}%
                </Badge>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="rounded-lg bg-secondary p-4 text-center">
                  <div className="text-xs text-muted-foreground">{courseName} ({courseMinutes} นาที)</div>
                  <div
                    className="mt-1 text-3xl font-semibold tabular-nums"
                    style={{ color: courseProfit >= 0 ? 'var(--primary)' : '#9a2f22' }}
                  >
                    {courseProfit >= 0 ? '+' : ''}
                    {baht(courseProfit)}
                  </div>
                  <div className="text-xs text-muted-foreground">กำไรขั้นต้นต่อ 1 ครั้งบริการ</div>
                </div>

                <table className="w-full text-sm">
                  <tbody>
                    <tr className="border-b border-line font-semibold">
                      <td className="py-2">ราคาขายต่อคอร์ส</td>
                      <td className="text-right tabular-nums">{baht(coursePrice)}</td>
                    </tr>
                    <tr className="border-b border-line">
                      <td className="py-2 text-muted-foreground">ต้นทุนวัตถุดิบ (BOM)</td>
                      <td className="text-right tabular-nums">-{baht(courseBomCost)}</td>
                    </tr>
                    <tr className="border-b border-line">
                      <td className="py-2 text-muted-foreground">ค่าแรง / ค่ามือหมอนวด</td>
                      <td className="text-right tabular-nums">-{baht(courseLaborCost)}</td>
                    </tr>
                    <tr className="border-b border-line">
                      <td className="py-2 text-muted-foreground">ค่าน้ำ + ค่าไฟเฉลี่ย ({courseMinutes} นาที)</td>
                      <td className="text-right tabular-nums">-{baht(courseUtilityCost)}</td>
                    </tr>
                    <tr className="border-b border-line font-medium">
                      <td className="py-2">ต้นทุนรวมต่อคอร์ส</td>
                      <td className="text-right tabular-nums text-[#9a2f22]">{baht(courseTotalCost)}</td>
                    </tr>
                  </tbody>
                </table>

                {/* Recommended Pricing Table */}
                <div className="rounded-lg border border-line bg-surface p-3">
                  <div className="mb-2 text-xs font-semibold text-ink">แนะนำราคาขายตามเป้าหมายกำไรขั้นต้น:</div>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    {[35, 45, 55].map((m) => {
                      const rec = recommendedPrice(m);
                      return (
                        <div key={m} className="rounded bg-white p-2 border border-line">
                          <div className="text-muted-foreground">เป้า {m}%</div>
                          <div className="mt-0.5 text-sm font-semibold text-primary">
                            {rec ? baht(rec, false) : 'ปรับค่ามือ'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Monthly Volume Projection */}
                <div className="rounded-lg bg-[#e8efdf] p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-primary">คาดการณ์กำไรต่อเดือน (30 วัน)</span>
                    <label className="flex items-center gap-1.5">
                      <span>ขายวันละ</span>
                      <input
                        type="number"
                        min={1}
                        className="h-7 w-14 rounded border border-line bg-white px-1.5 text-right font-semibold"
                        value={dailyVolume}
                        onChange={(e) => setDailyVolume(Math.max(1, num(e.target.value)))}
                      />
                      <span>คอร์ส</span>
                    </label>
                  </div>
                  <div className="mt-2 flex justify-between border-t border-[#d1dec6] pt-2 text-sm">
                    <span>ยอดขาย/เดือน: <strong>{baht(coursePrice * dailyVolume * 30, false)}</strong></span>
                    <span className="font-semibold text-primary">
                      กำไร: {baht(courseProfit * dailyVolume * 30, false)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}
