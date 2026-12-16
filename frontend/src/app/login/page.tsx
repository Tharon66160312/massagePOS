'use client';
import { useState } from 'react';
import Link from 'next/link';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const DEMO_ACCOUNTS = [
  { label: 'เจ้าของร้าน (ทุกสาขา)', email: 'owner@lamun.local', pass: 'owner1234' },
  { label: 'ผู้จัดการ (อารีย์)', email: 'manager@lamun.local', pass: 'manager1234' },
  { label: 'พนักงาน (อารีย์)', email: 'ploy@lamun.local', pass: 'staff1234' },
  { label: 'พนักงาน (ทองหล่อ)', email: 'mint@lamun.local', pass: 'staff1234' },
  { label: 'หมอนวด (อารีย์)', email: 'aoy@lamun.local', pass: 'therapist1234' },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function doLogin(eVal: string, pVal: string) {
    setBusy(true);
    setError('');
    const res = await signIn('credentials', { email: eVal, password: pVal, redirect: false });
    setBusy(false);
    if (res?.error) setError('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
    else {
      router.push('/');
      router.refresh();
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await doLogin(email, password);
  }

  return (
    <div className="grid min-h-screen grid-cols-1 bg-secondary lg:grid-cols-[640px_1fr]">
      <div className="hidden flex-col justify-between bg-primary px-16 py-14 text-primary-foreground lg:flex">
        <div>
          <div className="text-6xl font-semibold">ละมุน</div>
          <div className="mt-1 text-sm tracking-widest opacity-80">LAMUN MASSAGE · MULTI-BRANCH POS</div>
          <p className="mt-10 max-w-sm text-lg opacity-90">
            ให้ทุกการพักผ่อน เริ่มต้นอย่างราบรื่น — ระบบจัดการคิว ขายหน้าร้าน ค่ามือหมอนวด และคำนวณต้นทุนกำไรครบวงจร
          </p>
        </div>
        <div className="space-y-1 text-xs opacity-75">
          <div>สาขาอารีย์ (00000) · สาขาทองหล่อ (00001)</div>
          <div>รองรับ QR พร้อมเพย์ · แพ็กเกจข้ามสาขา · ใบกำกับภาษี VAT 7%</div>
        </div>
      </div>
      <div className="flex items-center justify-center p-8">
        <div className="w-full max-w-md space-y-5 rounded-lg bg-surface p-8 shadow-sm">
          <form onSubmit={submit} className="space-y-4">
            <div>
              <h1 className="text-2xl font-semibold text-ink">เข้าสู่ระบบ</h1>
              <p className="mt-1 text-sm text-muted-foreground">สำหรับเจ้าของร้าน ผู้จัดการ พนักงาน และหมอนวด</p>
            </div>
            <label className="block space-y-1.5 text-sm font-medium text-ink">
              อีเมล
              <Input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="block space-y-1.5 text-sm font-medium text-ink">
              รหัสผ่าน
              <Input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              {busy ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}
            </Button>
          </form>

          <div className="border-t border-line pt-4">
            <div className="mb-2 text-xs font-medium text-muted-foreground">เข้าใช้งานด่วน (บัญชีทดลอง):</div>
            <div className="flex flex-wrap gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.pass);
                    doLogin(acc.email, acc.pass);
                  }}
                  className="rounded-full border border-line bg-white px-3 py-1 text-xs font-medium text-ink transition-colors hover:border-primary hover:bg-tint hover:text-primary"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-line pt-3 text-center text-xs text-muted-foreground">
            ลูกค้าต้องการจองคิวนวดออนไลน์?{' '}
            <Link href="/book" className="font-semibold text-primary underline">
              เปิดหน้าจองคิวลูกค้า ↗
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
