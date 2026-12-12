'use client';
import { useCallback, useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ROLE_LABEL_CLIENT, type Role } from '@/lib/roles';
import { useBranch } from './BranchProvider';

type TeamTherapist = {
  id: number;
  name: string;
  specialty: string | null;
  years: number;
  status: 'AVAILABLE' | 'IN_SERVICE' | 'OFF_SHIFT';
  queueOrder: number;
};

type TeamUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  therapistId: number | null;
};

const ROLES: Role[] = ['OWNER', 'MANAGER', 'STAFF', 'THERAPIST'];

export function TeamAdminView({ currentRole }: { currentRole: Role }) {
  const { activeBranchId, activeBranch } = useBranch();
  const [therapists, setTherapists] = useState<TeamTherapist[]>([]);
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [toast, setToast] = useState('');

  const [tForm, setTForm] = useState({ name: '', specialty: 'นวดไทย', years: '3' });
  const [uForm, setUForm] = useState({ name: '', email: '', password: '', role: 'STAFF' as Role, therapistId: '' });

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(''), 3000);
  };

  const load = useCallback(async () => {
    const qs = activeBranchId ? `?branchId=${activeBranchId}` : '';
    const res = await fetch(`/api/team${qs}`);
    if (!res.ok) return;
    const d = await res.json();
    setTherapists(d.therapists ?? []);
    setUsers(d.users ?? []);
  }, [activeBranchId]);

  useEffect(() => {
    load();
  }, [load]);

  async function addTherapist(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/team', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'therapist',
        name: tForm.name,
        specialty: tForm.specialty,
        years: Number(tForm.years),
      }),
    });
    const data = await res.json();
    if (!res.ok) return flash(data.error ?? 'เพิ่มหมอนวดไม่สำเร็จ');
    flash(`เพิ่ม ${data.name} เข้าลำดับคิวแล้ว`);
    setTForm({ name: '', specialty: 'นวดไทย', years: '3' });
    load();
  }

  async function addUser(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/team', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'user',
        name: uForm.name,
        email: uForm.email,
        password: uForm.password,
        role: uForm.role,
        therapistId: uForm.therapistId ? Number(uForm.therapistId) : null,
      }),
    });
    const data = await res.json();
    if (!res.ok) return flash(data.error ?? 'สร้างบัญชีไม่สำเร็จ');
    flash(`สร้างบัญชี ${data.email} เรียบร้อย`);
    setUForm({ name: '', email: '', password: '', role: 'STAFF', therapistId: '' });
    load();
  }

  async function patchTeam(body: Record<string, unknown>) {
    const res = await fetch('/api/team', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) return flash(data.error ?? 'อัปเดตไม่สำเร็จ');
    load();
  }

  const activeQueue = therapists.filter((t) => t.status === 'AVAILABLE');

  return (
    <main className="workspace">
      <header className="workspace__head">
        <div>
          <h1>ทีมหมอนวด ลำดับวนคิว และสิทธิ์ผู้ใช้งาน {activeBranch ? `· ${activeBranch.name}` : ''}</h1>
          <p>จัดการคิวหมอนวดแบบวนรอบ (Round-Robin) สถานะเข้ากะ และกำหนดสิทธิ์พนักงาน (RBAC)</p>
        </div>
      </header>

      {/* Next in Round-Robin Queue Banner */}
      <div className="mt-6 flex items-center justify-between rounded-lg border border-primary bg-[#e8efdf] px-5 py-3.5 text-sm">
        <div>
          <span className="font-semibold text-primary">ลำดับคิวหมอนวดว่างถัดไป (Round-Robin): </span>
          {activeQueue.length === 0 ? (
            <span className="text-muted-foreground">ไม่มีหมอนวดที่ว่างในขณะนี้</span>
          ) : (
            activeQueue.map((t, idx) => (
              <span key={t.id} className="mr-3 inline-flex items-center gap-1 font-medium text-ink">
                <Badge variant={idx === 0 ? 'default' : 'success'}>คิวที่ {idx + 1}</Badge> {t.name} ({t.specialty})
              </span>
            ))
          )}
        </div>
        <span className="text-xs text-muted-foreground">เมื่อหมอนวดปิดบิล ระบบจะหมุนไปต่อท้ายคิวอัตโนมัติ</span>
      </div>

      <div className="mt-7 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-ink">ผังลำดับคิวและสถานะหมอนวด</h2>
          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th className="p-3">ลำดับคิว</th>
                  <th>หมอนวด</th>
                  <th>ความถนัด / ประสบการณ์</th>
                  <th>สถานะเข้ากะ</th>
                  <th className="text-right pr-3">จัดการลำดับคิว</th>
                </tr>
              </thead>
              <tbody>
                {therapists.map((t, idx) => (
                  <tr key={t.id} className="border-t border-line">
                    <td className="p-3">
                      <Badge variant={idx === 0 && t.status === 'AVAILABLE' ? 'default' : 'muted'}>#{idx + 1}</Badge>
                    </td>
                    <td className="font-semibold text-ink">{t.name}</td>
                    <td className="text-muted-foreground">
                      {t.specialty} · {t.years} ปี
                    </td>
                    <td>
                      <select
                        className="h-8 rounded border border-line bg-white px-2 text-xs font-medium"
                        value={t.status}
                        onChange={(e) => patchTeam({ action: 'therapist_status', id: t.id, status: e.target.value })}
                      >
                        <option value="AVAILABLE">● ว่าง (พร้อมรับคิว)</option>
                        <option value="IN_SERVICE">● กำลังนวด</option>
                        <option value="OFF_SHIFT">○ พักกะ / ออกกะ</option>
                      </select>
                    </td>
                    <td className="space-x-1.5 pr-3 text-right">
                      <Button size="sm" variant="ghost" onClick={() => patchTeam({ action: 'move_top', id: t.id })}>
                        ขึ้นคิวแรก
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => patchTeam({ action: 'rotate_queue', id: t.id })}>
                        วนไปท้ายคิว ↻
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>เพิ่มหมอนวดใหม่</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={addTherapist} className="space-y-3 text-sm">
              <label className="block space-y-1 font-medium">
                ชื่อหมอนวด
                <Input required placeholder="เช่น พี่ดาว" value={tForm.name} onChange={(e) => setTForm({ ...tForm, name: e.target.value })} />
              </label>
              <label className="block space-y-1 font-medium">
                ความถนัดหลัก
                <Input required placeholder="เช่น นวดไทย / อโรมา" value={tForm.specialty} onChange={(e) => setTForm({ ...tForm, specialty: e.target.value })} />
              </label>
              <label className="block space-y-1 font-medium">
                ประสบการณ์ (ปี)
                <Input type="number" min={0} required value={tForm.years} onChange={(e) => setTForm({ ...tForm, years: e.target.value })} />
              </label>
              <Button type="submit" className="w-full">+ เพิ่มหมอนวดเข้าทีม</Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* RBAC User Accounts Section */}
      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-ink">บัญชีผู้ใช้งานและกำหนดสิทธิ์ตามบทบาท (RBAC)</h2>
          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted text-muted-foreground">
                <tr>
                  <th className="p-3">ชื่อผู้ใช้</th>
                  <th>อีเมลเข้าสู่ระบบ</th>
                  <th>บทบาท (Role)</th>
                  <th>ขอบเขตสิทธิ์</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-t border-line">
                    <td className="p-3 font-medium">{u.name}</td>
                    <td className="font-mono text-xs text-muted-foreground">{u.email}</td>
                    <td>
                      {currentRole === 'OWNER' ? (
                        <select
                          className="h-8 rounded border border-line bg-white px-2 text-xs font-medium"
                          value={u.role}
                          onChange={(e) => patchTeam({ action: 'user_role', id: u.id, role: e.target.value })}
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>{ROLE_LABEL_CLIENT[r]}</option>
                          ))}
                        </select>
                      ) : (
                        <Badge variant="default">{ROLE_LABEL_CLIENT[u.role]}</Badge>
                      )}
                    </td>
                    <td className="text-xs text-muted-foreground">
                      {u.role === 'OWNER' || u.role === 'MANAGER'
                        ? 'เข้าถึงทุกหน้า + รายงานกำไร + ตั้งค่าร้าน'
                        : u.role === 'STAFF'
                          ? 'ขายหน้าร้าน + คิว + ลูกค้า + สต็อก (ไม่เห็นรายงานกำไร)'
                          : 'ดูเฉพาะกระดานคิวของร้าน'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>สร้างบัญชีผู้ใช้งานใหม่</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={addUser} className="space-y-3 text-sm">
              <label className="block space-y-1 font-medium">
                ชื่อพนักงาน
                <Input required placeholder="เช่น คุณเมย์" value={uForm.name} onChange={(e) => setUForm({ ...uForm, name: e.target.value })} />
              </label>
              <label className="block space-y-1 font-medium">
                อีเมลเข้าสู่ระบบ
                <Input type="email" required placeholder="may@lamun.local" value={uForm.email} onChange={(e) => setUForm({ ...uForm, email: e.target.value })} />
              </label>
              <label className="block space-y-1 font-medium">
                รหัสผ่านเริ่มต้น
                <Input type="password" required placeholder="อย่างน้อย 4 ตัวอักษร" value={uForm.password} onChange={(e) => setUForm({ ...uForm, password: e.target.value })} />
              </label>
              <label className="block space-y-1 font-medium">
                บทบาทสิทธิ์
                <select
                  className="h-10 w-full rounded-md border border-line bg-white px-2"
                  value={uForm.role}
                  onChange={(e) => setUForm({ ...uForm, role: e.target.value as Role })}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>{ROLE_LABEL_CLIENT[r]}</option>
                  ))}
                </select>
              </label>
              {uForm.role === 'THERAPIST' && (
                <label className="block space-y-1 font-medium">
                  ผูกกับรายชื่อหมอนวด
                  <select
                    className="h-10 w-full rounded-md border border-line bg-white px-2"
                    value={uForm.therapistId}
                    onChange={(e) => setUForm({ ...uForm, therapistId: e.target.value })}
                  >
                    <option value="">ไม่ผูก</option>
                    {therapists.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </label>
              )}
              <Button type="submit" className="w-full">+ สร้างบัญชีผู้ใช้</Button>
            </form>
          </CardContent>
        </Card>
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}
