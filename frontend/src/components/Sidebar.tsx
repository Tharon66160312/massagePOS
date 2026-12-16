'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { ACCESS_CLIENT, ROLE_LABEL_CLIENT, type Role } from '@/lib/roles';
import { useBranch } from './BranchProvider';

const NAV = [
  { area: 'pos', href: '/pos', label: 'ขายหน้าร้าน', icon: 'grid' },
  { area: 'queue', href: '/queue', label: 'การจองและคิว', icon: 'calendar' },
  { area: 'bills', href: '/bills', label: 'ประวัติบิลและใบเสร็จ', icon: 'receipt' },
  { area: 'customers', href: '/customers', label: 'ลูกค้าและสมาชิก', icon: 'users' },
  { area: 'packages', href: '/packages', label: 'แพ็กเกจและบัตรกำนัล', icon: 'card' },
  { area: 'inventory', href: '/inventory', label: 'สต็อกและของใช้ในร้าน', icon: 'grid' },
  { area: 'services', href: '/services', label: 'บริการ ห้อง และภาษี', icon: 'clock' },
  { area: 'team', href: '/team', label: 'ทีมหมอนวดและสิทธิ์', icon: 'user' },
  { area: 'branches', href: '/branches', label: 'จัดการสาขา', icon: 'grid' },
  { area: 'calculator', href: '/calculator', label: 'คำนวณต้นทุนและกำไร', icon: 'cash' },
  { area: 'reports', href: '/reports', label: 'รายงานและปิดกะ', icon: 'receipt' },
];

export function Sidebar({ name, role }: { name: string; role: Role }) {
  const path = usePathname();
  const { branches, activeBranch, canSwitchBranch } = useBranch();

  const branchContent = (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <div className="branch__name">{activeBranch?.name ?? 'สาขาอารีย์'}</div>
        {canSwitchBranch && branches.length > 1 && (
          <span
            style={{
              fontSize: 10,
              fontWeight: 600,
              color: 'var(--primary)',
              background: '#e5efe0',
              padding: '2px 6px',
              borderRadius: 99,
              whiteSpace: 'nowrap',
            }}
          >
            สลับสาขา ↗
          </span>
        )}
      </div>
      <div className="branch__meta">
        {activeBranch?.isMain ? 'สาขาหลัก' : `สาขา ${activeBranch?.code ?? ''}`} ·{' '}
        {activeBranch?.active === false ? 'ปิดชั่วคราว' : 'เปิดให้บริการ'}
      </div>
    </>
  );

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand__name">ละมุน</div>
        <div className="brand__sub">LAMUN MASSAGE</div>
      </div>

      {canSwitchBranch ? (
        <Link
          href="/branches"
          className="branch"
          title="ไปหน้าจัดการและสลับสาขา"
          style={{ display: 'block', height: 'auto', minHeight: 62, textDecoration: 'none', color: 'inherit' }}
        >
          {branchContent}
        </Link>
      ) : (
        <div className="branch" style={{ height: 'auto', minHeight: 62 }}>
          {branchContent}
        </div>
      )}

      <div className="eyebrow">WORKSPACE</div>
      <nav className="nav">
        {NAV.filter((n) => ACCESS_CLIENT[n.area].includes(role)).map((n) => (
          <Link key={n.href} href={n.href} className={`nav__item ${path.startsWith(n.href) ? 'is-active' : ''}`}>
            <img src={`/icons/${n.icon}.svg`} alt="" width={20} height={20} />
            {n.label}
          </Link>
        ))}
      </nav>
      <div className="sidebar__spacer" />
      <div className="card--soft role">
        <div className="role__title">สิทธิ์ {ROLE_LABEL_CLIENT[role]}</div>
        <div className="role__note">
          {canSwitchBranch ? `เข้าถึงได้ทุกสาขา (${branches.length} สาขา)` : `ประจำ${activeBranch?.name ?? ''}`}
        </div>
        <Link href="/book" target="_blank" className="link" style={{ display: 'inline-block', marginTop: 8 }}>
          เปิดหน้าจองคิวลูกค้า ↗
        </Link>
      </div>
      <div className="user">
        <div>
          <div className="user__name">{name}</div>
          <button className="user__logout" onClick={() => signOut({ callbackUrl: '/login' })}>
            ออกจากระบบ
          </button>
        </div>
        <img src="/icons/logout.svg" alt="" width={20} height={20} />
      </div>
    </aside>
  );
}
