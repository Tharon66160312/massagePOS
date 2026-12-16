'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { baht } from '@/lib/money';
import type { Role } from '@/lib/roles';
import { PAY_LABEL, type PayMethod } from '@/lib/types';
import { useBranch } from './BranchProvider';

type HistoryBill = {
  id: number;
  billNo: string;
  status: 'PAID' | 'HELD' | 'CANCELLED';
  subtotal: number;
  discount: number;
  voucherAmount: number;
  total: number;
  tip: number;
  tipMethod: PayMethod | null;
  createdAt: string;
  branch?: { id: number; code: string; name: string };
  customer?: { id: number; name: string; phone: string | null } | null;
  voucher?: { code: string } | null;
  payments: { id: number; method: PayMethod; amount: number }[];
  items: {
    id: number;
    minutes: number;
    price: number;
    quotaUsed: number;
    service: { id: number; name: string };
    therapist: { id: number; name: string } | null;
  }[];
};

const STATUS_META = {
  PAID: { label: 'ชำระแล้ว', variant: 'success' as const },
  HELD: { label: 'พักบิล', variant: 'warning' as const },
  CANCELLED: { label: 'ยกเลิก (Void)', variant: 'danger' as const },
};

const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const currentMonth = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 7);

export function BillsHistoryView({ role }: { role: Role }) {
  const canVoid = role === 'OWNER' || role === 'MANAGER';
  const { activeBranchId, activeBranch, canSwitchBranch } = useBranch();

  const [scope, setScope] = useState<'branch' | 'all'>('branch');
  const [range, setRange] = useState<'day' | 'month' | 'all'>('month');
  const [date, setDate] = useState(today());
  const [month, setMonth] = useState(currentMonth());
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PAID' | 'HELD' | 'CANCELLED'>('ALL');
  const [q, setQ] = useState('');
  const [bills, setBills] = useState<HistoryBill[]>([]);
  const [loading, setLoading] = useState(true);
  const [voidingId, setVoidingId] = useState<number | null>(null);
  const [toast, setToast] = useState('');

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(''), 4000);
  };

  const loadBills = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set('limit', '120');
    if (canSwitchBranch && scope === 'all') {
      params.set('branchId', 'all');
    } else if (activeBranchId) {
      params.set('branchId', String(activeBranchId));
    }
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    if (range === 'day' && date) params.set('date', date);
    if (range === 'month' && month) params.set('month', month);
    if (q.trim()) params.set('q', q.trim());

    try {
      const res = await fetch(`/api/bills?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) setBills(await res.json());
    } finally {
      setLoading(false);
    }
  }, [activeBranchId, canSwitchBranch, scope, statusFilter, range, date, month, q]);

  useEffect(() => {
    const t = setTimeout(loadBills, 180);
    return () => clearTimeout(t);
  }, [loadBills]);

  async function voidBill(b: HistoryBill) {
    const ok = window.confirm(
      `ยืนยันยกเลิกบิล ${b.billNo} (${baht(b.total)})?\n\nระบบจะเปลี่ยนสถานะเป็นยกเลิก (Void) พร้อมคืนสิทธิ์แพ็กเกจ บัตรกำนัล และสต็อกสินค้าปลีกให้โดยอัตโนมัติ`,
    );
    if (!ok) return;
    setVoidingId(b.id);
    try {
      const res = await fetch(`/api/bills/${b.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'VOID' }),
      });
      const data = await res.json();
      if (!res.ok) return flash(data.error ?? 'ยกเลิกบิลไม่สำเร็จ');
      flash(`ยกเลิกบิล ${b.billNo} และคืนยอดเรียบร้อย`);
      await loadBills();
    } finally {
      setVoidingId(null);
    }
  }

  const paidBills = bills.filter((b) => b.status === 'PAID');
  const heldCount = bills.filter((b) => b.status === 'HELD').length;
  const cancelledCount = bills.filter((b) => b.status === 'CANCELLED').length;
  const paidRevenue = paidBills.reduce((s, b) => s + b.total, 0);

  return (
    <main className="workspace">
      <header className="workspace__head">
        <div>
          <h1>
            ประวัติบิลและใบเสร็จ{' '}
            {canSwitchBranch && scope === 'all' ? '· ทุกสาขา' : activeBranch ? `· ${activeBranch.name}` : ''}
          </h1>
          <p>ค้นหาบิลย้อนหลัง พิมพ์สลิป 80mm / ใบกำกับภาษีเต็มรูป เรียกบิลพัก หรือยกเลิกบิล (Void)</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canSwitchBranch && (
            <>
              <button className={`chip ${scope === 'branch' ? 'is-active' : ''}`} onClick={() => setScope('branch')}>
                เฉพาะ {activeBranch?.name ?? 'สาขานี้'}
              </button>
              <button className={`chip ${scope === 'all' ? 'is-active' : ''}`} onClick={() => setScope('all')}>
                ทุกสาขา
              </button>
            </>
          )}
          <Button asChild>
            <Link href="/pos">+ เปิดบิลใหม่</Link>
          </Button>
        </div>
      </header>

      {/* KPI Summary */}
      <div className="mt-7 grid grid-cols-4 gap-3">
        {[
          ['ยอดขายสุทธิ (บิลชำระแล้ว)', baht(paidRevenue), `${paidBills.length} บิล`],
          ['บิลทั้งหมดที่แสดง', `${bills.length} บิล`, 'สูงสุด 120 รายการล่าสุด'],
          ['บิลพักรอคิดเงิน', `${heldCount} บิล`, 'กดเรียกกลับหน้า POS ได้ทันที'],
          ['บิลยกเลิก (Void)', `${cancelledCount} บิล`, canVoid ? 'คืนสต็อก/แพ็กเกจอัตโนมัติ' : 'เฉพาะเจ้าของ/ผู้จัดการ'],
        ].map(([label, val, sub]) => (
          <Card key={label} className="bg-white">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">{label}</div>
              <div className="mt-1 text-2xl font-semibold text-primary">{val}</div>
              <div className="mt-1 text-xs text-muted-foreground">{sub}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-3.5">
        <Input
          className="w-64"
          placeholder="ค้นหาเลขบิล, ชื่อลูกค้า หรือเบอร์โทร…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'PAID', 'HELD', 'CANCELLED'] as const).map((st) => (
            <button
              key={st}
              className={`chip !h-9 !px-3.5 text-xs ${statusFilter === st ? 'is-active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {st === 'ALL' ? 'ทุกสถานะ' : STATUS_META[st].label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {(['day', 'month', 'all'] as const).map((r) => (
            <button
              key={r}
              className={`chip !h-9 !px-3 text-xs ${range === r ? 'is-active' : ''}`}
              onClick={() => setRange(r)}
            >
              {r === 'day' ? 'รายวัน' : r === 'month' ? 'รายเดือน' : 'ทั้งหมด'}
            </button>
          ))}
          {range === 'day' && <Input type="date" className="w-36" value={date} onChange={(e) => setDate(e.target.value)} />}
          {range === 'month' && <Input type="month" className="w-36" value={month} onChange={(e) => setMonth(e.target.value)} />}
        </div>
      </div>

      {/* Bills Table */}
      <div className="mt-4 overflow-hidden rounded-xl border border-line bg-white">
        {loading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">กำลังโหลดประวัติบิล…</div>
        ) : bills.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">ไม่พบรายการบิลตามเงื่อนไขที่เลือก</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-line bg-secondary text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">เลขบิล / เวลา</th>
                  <th className="px-4 py-3 font-medium">ลูกค้า</th>
                  <th className="px-4 py-3 font-medium">รายการบริการ</th>
                  <th className="px-4 py-3 font-medium">ช่องทางชำระ</th>
                  <th className="px-4 py-3 text-right font-medium">ยอดสุทธิ</th>
                  <th className="px-4 py-3 font-medium">สถานะ</th>
                  <th className="px-4 py-3 text-right font-medium">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {bills.map((b) => {
                  const meta = STATUS_META[b.status];
                  const dt = new Date(b.createdAt);
                  return (
                    <tr key={b.id} className={b.status === 'CANCELLED' ? 'bg-red-50/40 opacity-80' : 'hover:bg-secondary/50'}>
                      <td className="px-4 py-3 align-top">
                        <div className="font-semibold text-ink">{b.billNo}</div>
                        <div className="text-xs text-muted-foreground">
                          {dt.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })}{' '}
                          {dt.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                        {canSwitchBranch && scope === 'all' && b.branch && (
                          <Badge variant="muted" className="mt-1">
                            {b.branch.name}
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-medium">{b.customer?.name ?? 'ลูกค้าทั่วไป (Walk-in)'}</div>
                        {b.customer?.phone && <div className="text-xs text-muted-foreground">{b.customer.phone}</div>}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="space-y-1">
                          {b.items.map((it) => (
                            <div key={it.id} className="text-xs">
                              <span className="font-medium text-ink">{it.service?.name ?? 'บริการ'}</span>
                              {it.minutes > 0 && <span className="text-muted-foreground"> ({it.minutes} นาที)</span>}
                              {it.therapist && <span className="text-muted-foreground"> · {it.therapist.name}</span>}
                              {it.quotaUsed > 0 && (
                                <span className="ml-1 rounded bg-tint px-1.5 py-0.5 text-[10px] font-medium text-primary">
                                  ตัดแพ็กเกจ
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top text-xs">
                        {b.payments.length > 0 ? (
                          <div className="space-y-0.5">
                            {b.payments.map((p) => (
                              <div key={p.id}>
                                {PAY_LABEL[p.method]}: <strong>{baht(p.amount)}</strong>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">{b.status === 'HELD' ? 'รอชำระ' : 'ตัดแพ็กเกจ/บัตรกำนัล'}</span>
                        )}
                        {b.voucher && (
                          <div className="text-[11px] text-primary">
                            Voucher {b.voucher.code} (-{baht(b.voucherAmount)})
                          </div>
                        )}
                        {b.tip > 0 && (
                          <div className="text-[11px] text-muted-foreground">
                            ทิป {baht(b.tip)} ({b.tipMethod ? PAY_LABEL[b.tipMethod] : ''})
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right align-top">
                        <div className={`font-semibold ${b.status === 'CANCELLED' ? 'line-through text-muted-foreground' : 'text-primary'}`}>
                          {baht(b.total)}
                        </div>
                        {b.discount > 0 && <div className="text-[11px] text-muted-foreground">ลด {baht(b.discount)}</div>}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <Badge variant={meta.variant}>{meta.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right align-top">
                        <div className="flex justify-end gap-2">
                          {b.status === 'HELD' && (
                            <Button size="sm" variant="secondary" asChild>
                              <Link href={`/pos?resume=${b.id}`}>เรียกมาคิดเงิน</Link>
                            </Button>
                          )}
                          {b.status !== 'HELD' && (
                            <Button size="sm" variant="outline" asChild>
                              <Link href={`/receipt/${b.id}`} target="_blank">
                                ใบเสร็จ ↗
                              </Link>
                            </Button>
                          )}
                          {canVoid && b.status !== 'CANCELLED' && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="border-red-200 text-red-700 hover:bg-red-50"
                              disabled={voidingId === b.id}
                              onClick={() => voidBill(b)}
                            >
                              {voidingId === b.id ? 'กำลังยกเลิก…' : 'ยกเลิกบิล'}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}
