'use client';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useBranch } from './BranchProvider';
import type { BranchItem } from '@/lib/types';

export function BranchesAdminView() {
  const { branches, activeBranchId, setActiveBranchId, refreshBranches } = useBranch();
  const [form, setForm] = useState({ code: '', name: '', branchCode: '00002', address: '', phone: '' });
  const [toast, setToast] = useState('');

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(''), 3000);
  };

  async function createBranch(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/branches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) return flash(data.error ?? 'เพิ่มสาขาไม่สำเร็จ');
    flash(`เปิดสาขา "${data.name}" (${data.code}) พร้อมเตียงเริ่มต้น 2 เตียงเรียบร้อย`);
    setForm({ code: '', name: '', branchCode: `0000${branches.length + 1}`, address: '', phone: '' });
    await refreshBranches();
  }

  async function patchBranch(id: number, patch: Partial<BranchItem>) {
    const res = await fetch('/api/branches', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...patch }),
    });
    if (!res.ok) return flash('อัปเดตสาขาไม่สำเร็จ');
    flash('บันทึกข้อมูลสาขาแล้ว');
    await refreshBranches();
  }

  return (
    <main className="workspace">
      <header className="workspace__head">
        <div>
          <h1>จัดการสาขา (Multi-Branch)</h1>
          <p>เพิ่มสาขาใหม่ ตั้งค่ารหัสสาขาภาษี (00000, 00001...) และสลับสาขาที่กำลังทำงาน</p>
        </div>
      </header>

      <div className="mt-7 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-3">
          {branches.map((b) => {
            const isCurrent = b.id === activeBranchId;
            return (
              <Card key={b.id} className={isCurrent ? 'border-2 border-primary bg-white' : 'bg-white'}>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-lg">{b.name}</CardTitle>
                    <Badge variant="muted">{b.code}</Badge>
                    {b.isMain && <Badge variant="default">สาขาหลัก</Badge>}
                    {isCurrent && <Badge variant="success">กำลังใช้งาน</Badge>}
                  </div>
                  <div className="flex items-center gap-2">
                    {!isCurrent && (
                      <Button size="sm" variant="secondary" onClick={() => setActiveBranchId(b.id)}>
                        สลับมาสาขานี้
                      </Button>
                    )}
                    <button
                      className="text-xs font-medium underline"
                      style={{ color: b.active ? 'var(--primary)' : '#9a2f22' }}
                      onClick={() => patchBranch(b.id, { active: !b.active })}
                    >
                      {b.active ? '● เปิดบริการ' : '○ ปิดชั่วคราว'}
                    </button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="text-xs text-muted-foreground">
                    รหัสสาขาภาษี: <strong>{b.branchCode}</strong> · โทร: {b.phone || '—'}
                  </div>
                  <div className="text-xs text-muted-foreground">ที่อยู่: {b.address || '—'}</div>
                  <div className="mt-3 grid grid-cols-4 gap-2 border-t border-line pt-3 text-center text-xs">
                    <div className="rounded bg-secondary p-2">
                      <div className="text-base font-semibold text-primary">{b._count?.rooms ?? 0}</div>
                      <div className="text-muted-foreground">ห้อง / เตียง</div>
                    </div>
                    <div className="rounded bg-secondary p-2">
                      <div className="text-base font-semibold text-primary">{b._count?.therapists ?? 0}</div>
                      <div className="text-muted-foreground">หมอนวด</div>
                    </div>
                    <div className="rounded bg-secondary p-2">
                      <div className="text-base font-semibold text-primary">{b._count?.users ?? 0}</div>
                      <div className="text-muted-foreground">พนักงาน</div>
                    </div>
                    <div className="rounded bg-secondary p-2">
                      <div className="text-base font-semibold text-primary">{b._count?.bills ?? 0}</div>
                      <div className="text-muted-foreground">บิลทั้งหมด</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>+ เปิดสาขาใหม่</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={createBranch} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 font-medium">
                  รหัสย่อสาขา (เลขบิล)
                  <Input
                    required
                    placeholder="เช่น SIL"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  />
                </label>
                <label className="space-y-1 font-medium">
                  รหัสสาขาภาษี (5 หลัก)
                  <Input
                    required
                    placeholder="00002"
                    value={form.branchCode}
                    onChange={(e) => setForm({ ...form, branchCode: e.target.value })}
                  />
                </label>
              </div>
              <label className="block space-y-1 font-medium">
                ชื่อสาขา
                <Input
                  required
                  placeholder="เช่น สาขาสีลม"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </label>
              <label className="block space-y-1 font-medium">
                เบอร์โทรสาขา
                <Input
                  placeholder="02-XXX-XXXX"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </label>
              <label className="block space-y-1 font-medium">
                ที่อยู่ (แสดงบนหัวใบกำกับภาษี)
                <Input
                  placeholder="เลขที่ ถนน แขวง เขต จังหวัด"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </label>
              <p className="text-xs text-muted-foreground">
                ระบบจะใช้เมนูบริการกลางและแพ็กเกจ/บัตรกำนัลร่วมกันทุกสาขา และสร้างเตียงเริ่มต้นให้ 2 เตียงอัตโนมัติ
              </p>
              <Button type="submit" className="w-full">
                ยืนยันสร้างสาขาใหม่
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}
