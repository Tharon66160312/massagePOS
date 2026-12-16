'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { BoardBooking } from '@/lib/types';
import { useBranch } from './BranchProvider';

const WARN_MS = 5 * 60_000; // Alert when <= 5 minutes remain

function playSpaChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 880]; // gentle D5 -> A5 bell chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.18;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.7);
    });
  } catch {
    // Ignore autoplay restriction before user interaction
  }
}

function fmtClock(ms: number) {
  const abs = Math.abs(Math.floor(ms / 1000));
  const m = Math.floor(abs / 60);
  const s = abs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function QueueAlertBar() {
  const pathname = usePathname();
  const { activeBranchId } = useBranch();
  const [inService, setInService] = useState<BoardBooking[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [soundOn, setSoundOn] = useState(true);
  const [dismissed, setDismissed] = useState<Record<string, boolean>>({});
  const alertedRef = useRef<Set<string>>(new Set());

  // Poll active bookings every 15s across all workspace pages
  useEffect(() => {
    let alive = true;
    const qs = activeBranchId ? `?branchId=${activeBranchId}` : '';
    const load = () =>
      fetch(`/api/bookings${qs}`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { bookings?: BoardBooking[] } | null) => {
          if (alive && d?.bookings) {
            setInService(d.bookings.filter((b) => b.status === 'IN_SERVICE'));
          }
        })
        .catch(() => {});
    load();
    const timer = setInterval(load, 15_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [activeBranchId]);

  // Tick local countdown every second only when there is at least one active session
  useEffect(() => {
    if (!inService.length) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [inService.length]);

  const urgent = inService
    .map((b) => {
      const remaining = new Date(b.endsAt).getTime() - now;
      const stage = remaining <= 0 ? 'OVER' : 'WARN';
      return { booking: b, remaining, stage, key: `${b.id}:${stage}` };
    })
    .filter((x) => x.remaining <= WARN_MS && !dismissed[x.key]);

  // Trigger a gentle chime once per booking alert stage (<= 5 min, or overtime <= 0)
  useEffect(() => {
    if (!soundOn || !urgent.length) return;
    let shouldChime = false;
    for (const item of urgent) {
      if (!alertedRef.current.has(item.key)) {
        alertedRef.current.add(item.key);
        shouldChime = true;
      }
    }
    if (shouldChime) playSpaChime();
  }, [urgent, soundOn]);

  if (!urgent.length) return null;

  return (
    <div
      className="print:hidden"
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        top: 14,
        right: 20,
        zIndex: 45,
        display: 'grid',
        gap: 8,
        maxWidth: 420,
        width: 'calc(100vw - 40px)',
      }}
    >
      {urgent.map(({ booking, remaining, stage, key }) => {
        const isOver = stage === 'OVER';
        return (
          <div
            key={key}
            style={{
              background: isOver ? '#fef2f2' : '#fffbeb',
              border: `1.5px solid ${isOver ? '#dc2626' : '#d97706'}`,
              borderRadius: 12,
              padding: '10px 14px',
              boxShadow: '0 10px 28px rgb(0 0 0 / 12%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: isOver ? '#b91c1c' : '#b45309',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span>{isOver ? '⏰ ครบเวลานวดแล้ว' : '🔔 ใกล้หมดเวลานวด'}</span>
                <span
                  style={{
                    fontVariantNumeric: 'tabular-nums',
                    background: isOver ? '#dc2626' : '#d97706',
                    color: '#fff',
                    padding: '1px 7px',
                    borderRadius: 99,
                    fontSize: 11,
                  }}
                >
                  {isOver ? `เกิน +${fmtClock(remaining)}` : `เหลือ ${fmtClock(remaining)}`}
                </span>
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)', marginTop: 3 }}>
                {booking.room.name} · {booking.service.name}
              </div>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                หมอนวด: {booking.therapist.name}
                {booking.customer ? ` · ลูกค้า: ${booking.customer.name}` : ''}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  title={soundOn ? 'ปิดเสียงแจ้งเตือน' : 'เปิดเสียงแจ้งเตือน'}
                  onClick={() => setSoundOn((s) => !s)}
                  style={{
                    fontSize: 11,
                    padding: '2px 6px',
                    borderRadius: 6,
                    border: '1px solid var(--line)',
                    background: '#fff',
                    color: 'var(--muted)',
                  }}
                >
                  {soundOn ? '🔊 เสียงเปิด' : '🔇 ปิดเสียง'}
                </button>
                <button
                  type="button"
                  aria-label="ปิดการแจ้งเตือนนี้"
                  onClick={() => setDismissed((d) => ({ ...d, [key]: true }))}
                  style={{ fontSize: 14, padding: '0 4px', color: 'var(--muted)' }}
                >
                  ✕
                </button>
              </div>
              {pathname !== '/queue' && (
                <Link
                  href="/queue"
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: 'var(--primary)',
                    textDecoration: 'underline',
                  }}
                >
                  จัดการที่หน้าคิว →
                </Link>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
