import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

/** Public catalog for customer self-service online booking across all active branches. */
export async function GET() {
  const [branches, services, therapists] = await Promise.all([
    prisma.branch.findMany({
      where: { active: true },
      select: { id: true, code: true, name: true, address: true, phone: true, isMain: true },
      orderBy: [{ isMain: 'desc' }, { id: 'asc' }],
    }),
    prisma.service.findMany({
      where: { active: true, minutes: { gt: 0 } },
      select: { id: true, name: true, description: true, minutes: true, price: true, category: true, tint: true },
      orderBy: { id: 'asc' },
    }),
    prisma.therapist.findMany({
      select: { id: true, branchId: true, name: true, specialty: true, years: true },
      orderBy: [{ queueOrder: 'asc' }, { id: 'asc' }],
    }),
  ]);
  return NextResponse.json({ branches, services, therapists });
}

const body = z.object({
  branchId: z.number().int(),
  serviceId: z.number().int(),
  therapistId: z.number().int().optional(),
  startsAt: z.string().datetime({ offset: true }),
  customerName: z.string().min(1).max(120),
  customerPhone: z.string().min(6).max(30),
  source: z.enum(['WEB', 'LINE_OA']).default('WEB'),
  note: z.string().max(300).optional(),
});

/** Public customer booking endpoint — auto-picks an open room & therapist in the chosen branch. */
export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'กรุณาเลือกสาขา กรอกชื่อ เบอร์โทร และวันเวลาให้ครบถ้วน' }, { status: 400 });
  const b = parsed.data;

  const [branch, service] = await Promise.all([
    prisma.branch.findFirst({ where: { id: b.branchId, active: true } }),
    prisma.service.findFirst({ where: { id: b.serviceId, active: true, minutes: { gt: 0 } } }),
  ]);
  if (!branch) return NextResponse.json({ error: 'ไม่พบสาขาที่เลือกหรือสาขาปิดให้บริการ' }, { status: 400 });
  if (!service) return NextResponse.json({ error: 'ไม่พบคอร์สนวดที่เลือก' }, { status: 400 });

  const startsAt = new Date(b.startsAt);
  const endsAt = new Date(startsAt.getTime() + service.minutes * 60_000);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const overlapping = await tx.booking.findMany({
        where: {
          branchId: branch.id,
          status: { in: ['BOOKED', 'IN_SERVICE'] },
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
        },
        select: { therapistId: true, roomId: true },
      });
      const busyTherapists = new Set(overlapping.map((o) => o.therapistId));
      const busyRooms = new Set(overlapping.map((o) => o.roomId));

      let therapistId = b.therapistId;
      if (therapistId) {
        const t = await tx.therapist.findFirst({ where: { id: therapistId, branchId: branch.id } });
        if (!t) throw new Error('NO_THERAPIST');
        if (busyTherapists.has(therapistId)) throw new Error('CLASH_THERAPIST');
      } else {
        const allTherapists = await tx.therapist.findMany({
          where: { branchId: branch.id, status: { not: 'OFF_SHIFT' } },
          orderBy: [{ queueOrder: 'asc' }, { id: 'asc' }],
        });
        const freeT = allTherapists.find((t) => !busyTherapists.has(t.id));
        if (!freeT) throw new Error('NO_THERAPIST');
        therapistId = freeT.id;
      }

      const allRooms = await tx.room.findMany({ where: { branchId: branch.id }, orderBy: { id: 'asc' } });
      const freeRoom = allRooms.find((r) => !busyRooms.has(r.id));
      if (!freeRoom) throw new Error('NO_ROOM');

      const customer = await tx.customer.upsert({
        where: { phone: b.customerPhone.trim() },
        update: { name: b.customerName.trim() },
        create: { name: b.customerName.trim(), phone: b.customerPhone.trim(), member: true },
      });

      return tx.booking.create({
        data: {
          branchId: branch.id,
          serviceId: service.id,
          therapistId,
          roomId: freeRoom.id,
          customerId: customer.id,
          startsAt,
          endsAt,
          source: b.source,
          note: b.note || null,
        },
        include: {
          branch: { select: { name: true, code: true, phone: true } },
          service: { select: { name: true, minutes: true, price: true } },
          therapist: { select: { name: true } },
          room: { select: { name: true } },
        },
      });
    });

    return NextResponse.json(
      {
        bookingNo: `BK-${result.branch.code}-${String(result.id).padStart(4, '0')}`,
        branch: result.branch.name,
        startsAt: result.startsAt,
        endsAt: result.endsAt,
        service: result.service,
        therapist: result.therapist.name,
        room: result.room.name,
      },
      { status: 201 },
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (msg === 'CLASH_THERAPIST')
      return NextResponse.json({ error: 'หมอนวดที่เลือกติดคิวในช่วงเวลานี้ กรุณาเลือกเวลาอื่นหรือให้ร้านจัดคิวให้' }, { status: 409 });
    if (msg === 'NO_THERAPIST')
      return NextResponse.json({ error: 'หมอนวดสาขานี้เต็มทุกท่านในช่วงเวลานี้ กรุณาเลือกเวลาหรือสาขาอื่น' }, { status: 409 });
    if (msg === 'NO_ROOM')
      return NextResponse.json({ error: 'ห้อง/เตียงสาขานี้เต็มในช่วงเวลานี้ กรุณาเลือกเวลาหรือสาขาอื่น' }, { status: 409 });
    throw e;
  }
}
