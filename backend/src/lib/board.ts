import { prisma } from './prisma';

/** Start/end of a Bangkok calendar day for a YYYY-MM-DD string (default: today). */
export function bangkokDayRange(date?: string) {
  const day = date ?? new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const start = new Date(`${day}T00:00:00+07:00`);
  return { day, start, end: new Date(start.getTime() + 86_400_000) };
}

/** Start/end of a Bangkok calendar month for a YYYY-MM string. */
export function bangkokMonthRange(month?: string) {
  const m = month ?? new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 7);
  const [y, mo] = m.split('-').map(Number);
  const start = new Date(`${m}-01T00:00:00+07:00`);
  const nextMonth = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
  const end = new Date(`${nextMonth}-01T00:00:00+07:00`);
  return { month: m, start, end };
}

/** Snapshot used by the queue board (REST + SSE), scoped to a branch. */
export async function getBoard(branchId: number) {
  const { start, end } = bangkokDayRange();
  const [branch, rooms, therapists, bookings] = await Promise.all([
    prisma.branch.findUnique({ where: { id: branchId }, select: { id: true, code: true, name: true } }),
    prisma.room.findMany({ where: { branchId }, orderBy: { id: 'asc' } }),
    prisma.therapist.findMany({ where: { branchId }, orderBy: [{ queueOrder: 'asc' }, { id: 'asc' }] }),
    prisma.booking.findMany({
      where: { branchId, startsAt: { gte: start, lt: end }, status: { not: 'CANCELLED' } },
      include: {
        service: { select: { name: true, minutes: true } },
        therapist: { select: { name: true } },
        room: { select: { name: true } },
        customer: { select: { name: true } },
      },
      orderBy: { startsAt: 'asc' },
    }),
  ]);
  return { now: new Date().toISOString(), branch, rooms, therapists, bookings };
}
