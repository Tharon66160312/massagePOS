'use client';
import { useCallback, useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { baht } from '@/lib/money';
import type { Room } from '@/lib/types';
import { useBranch } from './BranchProvider';

type ManagedService = {
  id: number;
  name: string;
  description: string | null;
  minutes: number;
  price: number;
  category: string;
  tint: string | null;
  commissionType: 'PERCENT' | 'FIXED';
  commissionValue: number;
  active: boolean;
};

type ShopSetting = {
  shopName: string;
  branchCode: string;
  taxId: string;
  address: string;
  phone: string;
  vatEnabled: boolean;
  vatIncluded: boolean;
  vatRate: number;
};

const CATEGORIES = ['นวดไทย', 'นวดน้ำมัน', 'นวดเฉพาะจุด', 'บริการเสริม', 'สินค้าปลีก'];

export function ServicesAdminView() {
  const { activeBranchId, activeBranch } = useBranch();
  const [tab, setTab] = useState<'services' | 'rooms' | 'tax'>('services');
  const [services, setServices] = useState<ManagedService[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [shop, setShop] = useState<ShopSetting | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [toast, setToast] = useState('');

  const [form, setForm] = useState({
    name: '',
    description: '',
    category: 'นวดไทย',
    minutes: '60',
    price: '450',
    commissionType: 'PERCENT' as 'PERCENT' | 'FIXED',
    commissionValue: '40',
  });

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(''), 3000);
  };

  const load = useCallback(async () => {
    const qs = activeBranchId ? `?branchId=${activeBranchId}` : '';
    const [sr, st] = await Promise.all([
      fetch(`/api/services${qs}`).then((r) => r.json()),
      fetch('/api/settings').then((r) => r.json()),
    ]);
    setServices(sr.services ?? []);
    setRooms(sr.rooms ?? []);
    setShop(st);
  }, [activeBranchId]);

  useEffect(() => {
    load();
  }, [load]);

  async function createService(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.name,
        description: form.description || undefined,
        category: form.category,
        minutes: Number(form.minutes),
        price: Number(form.price),
        commissionType: form.commissionType,
        commissionValue: Number(form.commissionValue),
      }),
    });
    const data = await res.json();
    if (!res.ok) return flash(data.error ?? 'เพิ่มบริการไม่สำเร็จ');
    flash('เพิ่มบริการใหม่เรียบร้อย');
    setShowNew(false);
    setForm({ name: '', description: '', category: 'นวดไทย', minutes: '60', price: '450', commissionType: 'PERCENT', commissionValue: '40' });
    load();
  }

  async function patchService(id: number, patch: Partial<ManagedService>) {
    const res = await fetch('/api/services', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...patch }),
    });
    if (!res.ok) return flash('อัปเดตบริการไม่สำเร็จ');
    flash('บันทึกการตั้งค่าบริการแล้ว');
    load();
  }

  async function createRoom(e: React.FormEvent) {
    e.preventDefault();
    if (!roomName.trim()) return;
    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: roomName.trim() }),
    });
    const data = await res.json();
    if (!res.ok) return flash(data.error ?? 'เพิ่มห้องไม่สำเร็จ');
    flash(`เพิ่ม ${data.name} เรียบร้อย`);
    setRoomName('');
    load();
  }

  async function saveShop(e: React.FormEvent) {
    e.preventDefault();
    if (!shop) return;
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(shop),
    });
    if (!res.ok) return flash('บันทึกข้อมูลภาษีไม่สำเร็จ');
    flash('บันทึกข้อมูลร้านและภาษีมูลค่าเพิ่ม (VAT) เรียบร้อย');
    load();
  }

  return (
    <main className="workspace">
      <header className="workspace__head">
        <div>
          <h1>บริการ ห้องนวด และตั้งค่าภาษี (Admin)</h1>
          <p>จัดการคอร์สนวด โครงสร้างค่ามือหมอนวด ห้อง/เตียง และข้อมูลออกใบกำกับภาษีเต็มรูป</p>
        </div>
        <div className="flex gap-2">
          <button className={`chip ${tab === 'services' ? 'is-active' : ''}`} onClick={() => setTab('services')}>
            บริการและอัตราค่ามือ ({services.length})
          </button>
          <button className={`chip ${tab === 'rooms' ? 'is-active' : ''}`} onClick={() => setTab('rooms')}>
            ห้องและเตียง ({activeBranch?.name ?? ''}: {rooms.length})
          </button>
          <button className={`chip ${tab === 'tax' ? 'is-active' : ''}`} onClick={() => setTab('tax')}>
            ข้อมูลร้าน & ใบกำกับภาษี (VAT)
          </button>
        </div>
      </header>

      {tab === 'services' && (
        <div className="mt-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink">รายการคอร์สบริการและโครงสร้างค่ามือ</h2>
            <Button variant="secondary" onClick={() => setShowNew((s) => !s)}>
              {showNew ? 'ปิดฟอร์ม' : '+ เพิ่มบริการใหม่'}
            </Button>
          </div>

          {showNew && (
            <form onSubmit={createService} className="grid grid-cols-6 gap-3 rounded-lg border border-line bg-surface p-4 text-sm">
              <label className="col-span-2 space-y-1 font-medium">
                ชื่อบริการ
                <Input required placeholder="เช่น นวดหินร้อน" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </label>
              <label className="space-y-1 font-medium">
                หมวดหมู่
                <select className="h-10 w-full rounded-md border border-line bg-white px-2" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 font-medium">
                เวลา (นาที, 0=เสริม)
                <Input type="number" min={0} required value={form.minutes} onChange={(e) => setForm({ ...form, minutes: e.target.value })} />
              </label>
              <label className="space-y-1 font-medium">
                ราคา (฿)
                <Input type="number" min={0} required value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
              </label>
              <div className="flex items-end">
                <Button type="submit" className="w-full">บันทึกบริการ</Button>
              </div>
              <label className="col-span-3 space-y-1 font-medium">
                คำอธิบายบริการ
                <Input placeholder="รายละเอียดสั้นๆ แสดงบนการ์ดหน้า POS" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </label>
              <label className="col-span-2 space-y-1 font-medium">
                รูปแบบค่ามือหมอนวด
                <select
                  className="h-10 w-full rounded-md border border-line bg-white px-2"
                  value={form.commissionType}
                  onChange={(e) => setForm({ ...form, commissionType: e.target.value as 'PERCENT' | 'FIXED' })}
                >
                  <option value="PERCENT">แบ่งเป็นเปอร์เซ็นต์ (% ของราคา)</option>
                  <option value="FIXED">เหมาบาทคงที่ต่อคอร์ส (฿)</option>
                </select>
              </label>
              <label className="space-y-1 font-medium">
                ค่ามือ ({form.commissionType === 'PERCENT' ? '%' : '฿'})
                <Input type="number" min={0} required value={form.commissionValue} onChange={(e) => setForm({ ...form, commissionValue: e.target.value })} />
              </label>
            </form>
          )}

          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th className="p-3">รหัส</th>
                  <th>บริการ</th>
                  <th>หมวดหมู่</th>
                  <th>ระยะเวลา</th>
                  <th>ราคาขาย (฿)</th>
                  <th>รูปแบบค่ามือ</th>
                  <th>อัตราค่ามือ</th>
                  <th>ค่ามือที่ได้/คอร์ส</th>
                  <th>สถานะ</th>
                </tr>
              </thead>
              <tbody>
                {services.map((s) => {
                  const estComm =
                    s.commissionType === 'PERCENT' ? Math.round((s.price * s.commissionValue) / 100) : s.commissionValue;
                  return (
                    <tr key={s.id} className="border-t border-line">
                      <td className="p-3 font-mono text-xs text-muted-foreground">{String(s.id).padStart(2, '0')}</td>
                      <td>
                        <div className="font-medium text-ink">{s.name}</div>
                        <div className="text-xs text-muted-foreground">{s.description}</div>
                      </td>
                      <td><Badge variant="muted">{s.category}</Badge></td>
                      <td className="tabular-nums">{s.minutes > 0 ? `${s.minutes} นาที` : 'บริการเสริม/ปลีก'}</td>
                      <td>
                        <input
                          type="number"
                          className="h-8 w-24 rounded border border-line bg-white px-2 text-right tabular-nums"
                          defaultValue={s.price}
                          onBlur={(e) => {
                            const val = Number(e.target.value);
                            if (val !== s.price) patchService(s.id, { price: val });
                          }}
                        />
                      </td>
                      <td>
                        <select
                          className="h-8 rounded border border-line bg-white px-2 text-xs"
                          value={s.commissionType}
                          onChange={(e) => patchService(s.id, { commissionType: e.target.value as 'PERCENT' | 'FIXED' })}
                        >
                          <option value="PERCENT">% เปอร์เซ็นต์</option>
                          <option value="FIXED">฿ บาทคงที่</option>
                        </select>
                      </td>
                      <td>
                        <input
                          type="number"
                          className="h-8 w-20 rounded border border-line bg-white px-2 text-right tabular-nums"
                          defaultValue={s.commissionValue}
                          onBlur={(e) => {
                            const val = Number(e.target.value);
                            if (val !== s.commissionValue) patchService(s.id, { commissionValue: val });
                          }}
                        />
                        <span className="ml-1 text-xs text-muted-foreground">
                          {s.commissionType === 'PERCENT' ? '%' : '฿'}
                        </span>
                      </td>
                      <td className="tabular-nums font-semibold text-primary">{baht(estComm, false)}</td>
                      <td>
                        <button
                          className="text-xs font-medium underline"
                          style={{ color: s.active ? 'var(--primary)' : '#9a2f22' }}
                          onClick={() => patchService(s.id, { active: !s.active })}
                        >
                          {s.active ? '● เปิดขาย' : '○ ปิดชั่วคราว'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'rooms' && (
        <div className="mt-7 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {rooms.map((r) => (
              <Card key={r.id} className="bg-white">
                <CardHeader>
                  <CardTitle>{r.name}</CardTitle>
                  <Badge variant={r.status === 'AVAILABLE' ? 'success' : r.status === 'CLEANING' ? 'warning' : 'danger'}>
                    {r.status === 'AVAILABLE' ? 'ว่าง' : r.status === 'CLEANING' ? 'รอทำความสะอาด' : 'กำลังใช้งาน'}
                  </Badge>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  รหัสห้อง #{r.id} · พร้อมผูกกับคิวและหน้าขายหน้าร้าน
                </CardContent>
              </Card>
            ))}
          </div>
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>เพิ่มห้อง / เตียงนวดใหม่</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={createRoom} className="space-y-3 text-sm">
                <label className="block space-y-1 font-medium">
                  ชื่อห้องหรือหมายเลขเตียง
                  <Input
                    required
                    placeholder="เช่น เตียง 05 หรือ ห้อง VIP 01"
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                  />
                </label>
                <Button type="submit" className="w-full">+ เพิ่มห้อง/เตียง</Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'tax' && shop && (
        <Card className="mt-7 max-w-2xl bg-white">
          <CardHeader>
            <CardTitle>ข้อมูลนิติบุคคล / ร้านค้า สำหรับใบเสร็จและใบกำกับภาษี</CardTitle>
            <Badge variant={shop.vatEnabled ? 'success' : 'muted'}>
              {shop.vatEnabled ? `จดทะเบียน VAT ${shop.vatRate}%` : 'ไม่คิด VAT'}
            </Badge>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveShop} className="space-y-4 text-sm">
              <div className="grid grid-cols-3 gap-3">
                <label className="col-span-2 space-y-1 font-medium">
                  ชื่อบริษัท / ชื่อร้านบนหัวใบกำกับภาษี
                  <Input value={shop.shopName} onChange={(e) => setShop({ ...shop, shopName: e.target.value })} />
                </label>
                <label className="space-y-1 font-medium">
                  รหัสสาขา (00000 = สำนักงานใหญ่)
                  <Input value={shop.branchCode} onChange={(e) => setShop({ ...shop, branchCode: e.target.value })} />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 font-medium">
                  เลขประจำตัวผู้เสียภาษีอากร (13 หลัก)
                  <Input value={shop.taxId} onChange={(e) => setShop({ ...shop, taxId: e.target.value })} />
                </label>
                <label className="space-y-1 font-medium">
                  เบอร์โทรศัพท์ร้าน
                  <Input value={shop.phone} onChange={(e) => setShop({ ...shop, phone: e.target.value })} />
                </label>
              </div>
              <label className="block space-y-1 font-medium">
                ที่อยู่สถานประกอบการ
                <Input value={shop.address} onChange={(e) => setShop({ ...shop, address: e.target.value })} />
              </label>
              <div className="grid grid-cols-3 gap-3 rounded-lg bg-secondary p-3">
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={shop.vatEnabled}
                    onChange={(e) => setShop({ ...shop, vatEnabled: e.target.checked })}
                  />
                  แสดงแยกภาษีมูลค่าเพิ่ม (VAT)
                </label>
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={shop.vatIncluded}
                    onChange={(e) => setShop({ ...shop, vatIncluded: e.target.checked })}
                  />
                  ราคาบริการรวม VAT แล้ว (Include VAT)
                </label>
                <label className="flex items-center gap-2 font-medium">
                  อัตรา VAT (%)
                  <Input
                    type="number"
                    className="h-8 w-16"
                    value={shop.vatRate}
                    onChange={(e) => setShop({ ...shop, vatRate: Number(e.target.value) })}
                  />
                </label>
              </div>
              <Button type="submit">บันทึกการตั้งค่าใบกำกับภาษี</Button>
            </form>
          </CardContent>
        </Card>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}
