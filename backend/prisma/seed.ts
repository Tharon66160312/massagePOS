import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

/**
 * Populate realistic operational data (customers, today's live bookings, paid bills
 * across today & this month, 1 held bill, and stock movements) if no bills exist yet.
 * Safe & idempotent: never overwrites existing production transactions.
 */
async function seedRealisticActivity() {
  if ((await prisma.bill.count()) >= 15) return;

  const branches = await prisma.branch.findMany({ orderBy: [{ isMain: 'desc' }, { id: 'asc' }] });
  const ari = branches.find((b) => b.code === 'ARI') ?? branches[0];
  const thg = branches.find((b) => b.code === 'THG') ?? branches[1] ?? ari;
  if (!ari) return;

  const services = await prisma.service.findMany({ orderBy: { id: 'asc' } });
  const byName = (part: string) => services.find((s) => s.name.includes(part)) ?? services[0];
  const sThai = byName('นวดไทย');
  const sAroma = byName('นวดอโรมา');
  const sFoot = byName('นวดเท้า');
  const sNeck = byName('นวดคอ');
  const sHerb = byName('นวดประคบ');
  const sCoco = byName('น้ำมันมะพร้าว');
  const sAddonOil = byName('น้ำมันอโรมา (เสริม)');
  const sBalm = byName('ยาหม่อง');

  // Extra realistic Thai customers
  const extraCustomers = [
    { name: 'คุณธนกฤต วัฒนากูล', phone: '089-456-1122', member: true, notes: 'ปวดหลังส่วนล่าง ชอบนวดไทยน้ำหนักมือแรง', allergies: null },
    { name: 'คุณกัญญาภัทร สุขสำราญ', phone: '086-331-7890', member: true, notes: 'ชอบนวดอโรมา 90 นาที ห้องเงียบๆ', allergies: 'แพ้พิมเสนและการบูร' },
    { name: 'คุณปวริศร์ เจริญสุข', phone: '092-774-5521', member: true, notes: 'ออฟฟิศซินโดรม เน้นคอ บ่า ไหล่ และสะบัก', allergies: null },
    { name: 'คุณณัฐธิดา วงศ์สุวรรณ', phone: '081-998-3412', member: true, notes: 'ชอบประคบสมุนไพรอุ่นๆ + นวดเท้า', allergies: null },
    { name: 'คุณเอกภพ รัตนโชติ', phone: '095-612-8840', member: true, notes: 'ลูกค้าประจำสาขาทองหล่อ นวดน้ำมันมะพร้าว', allergies: 'แพ้กลิ่นลาเวนเดอร์' },
  ];
  for (const c of extraCustomers) {
    await prisma.customer.upsert({ where: { phone: c.phone }, update: {}, create: c });
  }
  const customers = await prisma.customer.findMany({ orderBy: { id: 'asc' } });
  const plans = await prisma.packagePlan.findMany({ orderBy: { id: 'asc' } });
  if (customers.length >= 3 && plans.length >= 3) {
    const existingPkgs = await prisma.customerPackage.count({ where: { customerId: customers[1].id } });
    if (existingPkgs === 0) {
      await prisma.customerPackage.createMany({
        data: [
          { customerId: customers[1].id, planId: plans[2].id, totalQuota: 600, remainingQuota: 420, expiresAt: new Date(Date.now() + 280 * 86_400_000) },
          { customerId: customers[2].id, planId: plans[1].id, totalQuota: 5, remainingQuota: 3, expiresAt: new Date(Date.now() + 140 * 86_400_000) },
        ],
      });
    }
  }

  const now = Date.now();
  const min = 60_000;
  const hour = 60 * min;

  // Helper to seed live queue + bills + stock movements for a branch
  async function populateBranch(branch: { id: number; code: string; name: string }, isMainBranch: boolean) {
    const rooms = await prisma.room.findMany({ where: { branchId: branch.id }, orderBy: { id: 'asc' } });
    const therapists = await prisma.therapist.findMany({ where: { branchId: branch.id }, orderBy: { queueOrder: 'asc' } });
    const invItems = await prisma.inventoryItem.findMany({ where: { branchId: branch.id }, orderBy: { id: 'asc' } });
    if (rooms.length < 3 || therapists.length < 3) return;

    // 1) Today's Live Bookings (so /queue shows active countdowns, cleaning room & LINE OA/Web appointments)
    await prisma.booking.createMany({
      data: [
        // Completed earlier today
        {
          branchId: branch.id,
          customerId: customers[0]?.id,
          serviceId: sThai.id,
          therapistId: therapists[2].id,
          roomId: rooms[2].id,
          startsAt: new Date(now - 2.5 * hour),
          endsAt: new Date(now - 1.5 * hour),
          status: 'DONE',
          source: 'WALK_IN',
        },
        // Currently IN_SERVICE (nearly done — ~8 mins left, triggers red/urgent countdown)
        {
          branchId: branch.id,
          customerId: customers[1]?.id,
          serviceId: sAroma.id,
          therapistId: therapists[0].id,
          roomId: rooms[0].id,
          startsAt: new Date(now - 52 * min),
          endsAt: new Date(now + 8 * min),
          status: 'IN_SERVICE',
          source: 'LINE_OA',
          note: 'เน้นผ่อนคลายช่วงไหล่',
        },
        // Currently IN_SERVICE (~40 mins left)
        {
          branchId: branch.id,
          customerId: customers[2]?.id,
          serviceId: sHerb.id,
          therapistId: therapists[1].id,
          roomId: rooms[1].id,
          startsAt: new Date(now - 50 * min),
          endsAt: new Date(now + 40 * min),
          status: 'IN_SERVICE',
          source: 'WEB',
        },
        // Upcoming appointment from LINE OA
        {
          branchId: branch.id,
          customerId: customers[3]?.id,
          serviceId: sCoco.id,
          therapistId: therapists[2].id,
          roomId: rooms[3]?.id ?? rooms[2].id,
          startsAt: new Date(now + 35 * min),
          endsAt: new Date(now + 95 * min),
          status: 'BOOKED',
          source: 'LINE_OA',
        },
        // Upcoming appointment from Phone
        {
          branchId: branch.id,
          customerId: customers[4]?.id,
          serviceId: sFoot.id,
          therapistId: therapists[0].id,
          roomId: rooms[0].id,
          startsAt: new Date(now + 75 * min),
          endsAt: new Date(now + 135 * min),
          status: 'BOOKED',
          source: 'PHONE',
        },
      ],
    });

    // Sync room & therapist live statuses to match active bookings
    await prisma.room.update({ where: { id: rooms[0].id }, data: { status: 'IN_USE' } });
    await prisma.room.update({ where: { id: rooms[1].id }, data: { status: 'IN_USE' } });
    await prisma.room.update({ where: { id: rooms[2].id }, data: { status: 'CLEANING' } });
    await prisma.therapist.update({ where: { id: therapists[0].id }, data: { status: 'IN_SERVICE' } });
    await prisma.therapist.update({ where: { id: therapists[1].id }, data: { status: 'IN_SERVICE' } });

    // 2) Paid bills across earlier days this month + today (so Daily, Monthly & P&L Calculator show realistic profit!)
    const bangkokDay = new Date(now + 7 * hour).toISOString().slice(0, 10);
    const dayOfMonth = Number(bangkokDay.slice(8, 10));
    const ym = bangkokDay.slice(0, 7);

    let billSeq = isMainBranch ? 200 : 100;
    const mkBill = async (
      createdAt: Date,
      custIdx: number,
      items: { svc: typeof sThai; mins: number; tIdx: number; rIdx: number }[],
      method: 'CASH' | 'PROMPTPAY' | 'CARD',
      tip: number,
      discount = 0,
    ) => {
      billSeq += 1;
      const billNo = `LM-${branch.code}-${String(billSeq).padStart(5, '0')}`;
      const built = items.map((it) => {
        const price = it.svc.minutes === 0 ? it.svc.price : Math.round((it.svc.price * it.mins) / it.svc.minutes);
        const commission =
          it.svc.commissionType === 'PERCENT'
            ? Math.round((price * it.svc.commissionValue) / 100)
            : it.svc.minutes === 0
              ? it.svc.commissionValue
              : Math.round((it.svc.commissionValue * it.mins) / it.svc.minutes);
        return {
          serviceId: it.svc.id,
          therapistId: therapists[it.tIdx % therapists.length].id,
          roomId: rooms[it.rIdx % rooms.length].id,
          minutes: it.mins,
          price,
          commission,
        };
      });
      const subtotal = built.reduce((n, i) => n + i.price, 0);
      const total = Math.max(0, subtotal - discount);
      await prisma.bill.create({
        data: {
          branchId: branch.id,
          billNo,
          status: 'PAID',
          customerId: customers[custIdx % customers.length]?.id,
          subtotal,
          discount,
          total,
          tip,
          tipMethod: tip > 0 ? method : null,
          createdAt,
          items: { create: built },
          payments: { create: [{ method, amount: total }] },
        },
      });
    };

    // Today's bills (Peak hours 10:00 - 15:00 Bangkok time)
    const todaySlots: [string, number, { svc: typeof sThai; mins: number; tIdx: number; rIdx: number }[], 'CASH' | 'PROMPTPAY' | 'CARD', number, number][] = [
      ['10:15', 0, [{ svc: sThai, mins: 90, tIdx: 0, rIdx: 0 }, { svc: sBalm, mins: 0, tIdx: 0, rIdx: 0 }], 'PROMPTPAY', 100, 0],
      ['11:10', 1, [{ svc: sAroma, mins: 90, tIdx: 1, rIdx: 1 }, { svc: sAddonOil, mins: 0, tIdx: 1, rIdx: 1 }], 'CARD', 100, 50],
      ['12:30', 2, [{ svc: sFoot, mins: 60, tIdx: 2, rIdx: 2 }, { svc: sNeck, mins: 30, tIdx: 2, rIdx: 2 }], 'CASH', 50, 0],
      ['13:40', 3, [{ svc: sHerb, mins: 90, tIdx: 0, rIdx: 0 }], 'PROMPTPAY', 100, 0],
      ['14:25', 4, [{ svc: sCoco, mins: 90, tIdx: 1, rIdx: 1 }], 'PROMPTPAY', 100, 0],
      ['15:05', 5, [{ svc: sAroma, mins: 120, tIdx: 2, rIdx: 2 }], 'CARD', 150, 100],
    ];
    for (const [hhmm, cIdx, items, method, tip, disc] of todaySlots) {
      await mkBill(new Date(`${bangkokDay}T${hhmm}:00+07:00`), cIdx, items, method, tip, disc);
    }

    // Monthly historical bills across earlier days of this month so Monthly P&L shows realistic profitable shop (~160k–210k/mo)
    const pastDays = Math.min(dayOfMonth - 1, 12);
    const combos = [
      [{ svc: sAroma, mins: 90, tIdx: 0, rIdx: 0 }, { svc: sHerb, mins: 90, tIdx: 1, rIdx: 1 }],
      [{ svc: sThai, mins: 120, tIdx: 2, rIdx: 2 }, { svc: sCoco, mins: 90, tIdx: 0, rIdx: 0 }],
      [{ svc: sAroma, mins: 120, tIdx: 1, rIdx: 1 }, { svc: sFoot, mins: 60, tIdx: 2, rIdx: 2 }, { svc: sBalm, mins: 0, tIdx: 1, rIdx: 1 }],
      [{ svc: sHerb, mins: 120, tIdx: 0, rIdx: 0 }, { svc: sCoco, mins: 90, tIdx: 1, rIdx: 1 }, { svc: sAddonOil, mins: 0, tIdx: 1, rIdx: 1 }],
    ];
    const methods: ('CASH' | 'PROMPTPAY' | 'CARD')[] = ['PROMPTPAY', 'CASH', 'CARD'];
    for (let d = 1; d <= pastDays; d++) {
      const dd = String(d).padStart(2, '0');
      for (let k = 0; k < 4; k++) {
        const hh = String(11 + k * 2).padStart(2, '0');
        await mkBill(
          new Date(`${ym}-${dd}T${hh}:20:00+07:00`),
          d + k,
          combos[(d + k) % combos.length],
          methods[(d + k) % methods.length],
          100,
          k === 3 ? 50 : 0,
        );
      }
    }

    // 1 Held bill at the branch so staff can demo resuming a held bill on /pos
    billSeq += 1;
    await prisma.bill.create({
      data: {
        branchId: branch.id,
        billNo: `LM-${branch.code}-${String(billSeq).padStart(5, '0')}`,
        status: 'HELD',
        customerId: customers[0]?.id,
        subtotal: sThai.price + sAddonOil.price,
        discount: 0,
        total: sThai.price + sAddonOil.price,
        items: {
          create: [
            { serviceId: sThai.id, therapistId: therapists[2].id, roomId: rooms[2].id, minutes: 60, price: sThai.price, commission: Math.round(sThai.price * 0.4), note: 'ลูกค้าขอพักบิลรอเพื่อนเพิ่มคอร์ส' },
            { serviceId: sAddonOil.id, therapistId: therapists[2].id, roomId: rooms[2].id, minutes: 0, price: sAddonOil.price, commission: 20 },
          ],
        },
      },
    });

    // 3) Stock movement logs (Restock, Consumable Issues, Retail Sales)
    if (invItems.length >= 5) {
      await prisma.stockMovement.createMany({
        data: [
          { itemId: invItems[0].id, type: 'SALE', delta: -3, note: `ขายหน้าร้าน ${branch.name}` },
          { itemId: invItems[1].id, type: 'SALE', delta: -2, note: `ขายหน้าร้าน ${branch.name}` },
          { itemId: invItems[3].id, type: 'ISSUE', delta: -2, note: 'เบิกน้ำมันอโรมาเติมห้องนวด' },
          { itemId: invItems[4].id, type: 'ISSUE', delta: -8, note: 'เบิกลูกประคบสมุนไพรสดรอบสัปดาห์' },
          { itemId: invItems[5].id, type: 'RESTOCK', delta: 20, note: 'รับผ้าเช็ดตัวชุดใหม่เข้าคลัง' },
        ],
      });
    }
  }

  await populateBranch(ari, true);
  if (thg.id !== ari.id) await populateBranch(thg, false);
  console.log('seeded realistic shop activity (bookings, bills, held bill & stock movements)');
}

async function main() {
  if ((await prisma.branch.count()) > 0) {
    if ((await prisma.monthlyExpense.count()) === 0) {
      const curMonth = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 7);
      const branches = await prisma.branch.findMany({ orderBy: { id: 'asc' } });
      for (const b of branches) {
        const isAri = b.code === 'ARI';
        await prisma.monthlyExpense.upsert({
          where: { branchId_month: { branchId: b.id, month: curMonth } },
          update: {},
          create: {
            branchId: b.id,
            month: curMonth,
            waterUnits: isAri ? 45 : 52,
            waterRate: 18,
            waterCost: isAri ? 810 : 936,
            electricUnits: isAri ? 1250 : 1600,
            electricRate: isAri ? 5.5 : 6,
            electricCost: isAri ? 6875 : 9600,
            staffWages: isAri ? 32000 : 36000,
            materialExtra: isAri ? 4500 : 5800,
            rentCost: isAri ? 45000 : 65000,
            otherCost: isAri ? 3500 : 4200,
            note: `ค่าใช้จ่ายตัวอย่าง ${b.name}`,
          },
        });
      }
      console.log('seeded monthly expenses');
    }
    await seedRealisticActivity();
    console.log('already seeded');
    return;
  }

  // 1. Seed 2 demo branches: Ari (Head Office) & Thonglor (Branch 00001)
  const ari = await prisma.branch.create({
    data: {
      code: 'ARI',
      name: 'สาขาอารีย์',
      branchCode: '00000',
      address: '88/8 ซอยอารีย์ 2 แขวงสามเสนใน เขตพญาไท กรุงเทพมหานคร 10400',
      phone: '02-123-4567',
      isMain: true,
      active: true,
    },
  });
  const thg = await prisma.branch.create({
    data: {
      code: 'THG',
      name: 'สาขาทองหล่อ',
      branchCode: '00001',
      address: '155 ซอยทองหล่อ 13 แขวงคลองตันเหนือ เขตวัฒนา กรุงเทพมหานคร 10110',
      phone: '02-987-6543',
      isMain: false,
      active: true,
    },
  });

  // 2. Shared Service Catalog (central menu & pricing across all branches)
  await prisma.service.createMany({
    data: [
      { name: 'นวดไทย', description: 'คลายเส้น ผ่อนคลายทั้งร่างกาย', minutes: 60, price: 350, category: 'นวดไทย', tint: '#e9eedf' },
      { name: 'นวดอโรมา', description: 'สัมผัสอ่อนโยน พร้อมน้ำมันหอม', minutes: 60, price: 650, category: 'นวดน้ำมัน', tint: '#f2eadd' },
      { name: 'นวดเท้า', description: 'เติมความเบาสบายให้ทุกก้าว', minutes: 60, price: 350, category: 'นวดเฉพาะจุด', tint: '#e8ede7' },
      { name: 'นวดคอ บ่า ไหล่', description: 'ผ่อนคลายความล้าจากการทำงาน', minutes: 30, price: 250, category: 'นวดเฉพาะจุด', tint: '#eee8e1' },
      { name: 'นวดประคบสมุนไพร', description: 'อุ่นสบาย ด้วยสมุนไพรไทย', minutes: 90, price: 750, category: 'นวดไทย', tint: '#eae9d8' },
      { name: 'นวดน้ำมันมะพร้าว', description: 'บำรุงผิว พร้อมคลายความตึง', minutes: 60, price: 550, category: 'นวดน้ำมัน', tint: '#e9eee7' },
      { name: 'น้ำมันอโรมา (เสริม)', description: 'เพิ่มน้ำมันหอมระเหย', minutes: 0, price: 100, category: 'บริการเสริม', tint: '#f2eadd', commissionType: 'FIXED', commissionValue: 20 },
      { name: 'ลูกประคบสมุนไพร (เสริม)', description: 'เพิ่มประคบร้อน', minutes: 0, price: 150, category: 'บริการเสริม', tint: '#eae9d8', commissionType: 'FIXED', commissionValue: 30 },
      { name: 'ยาหม่องสมุนไพรละมุน 50g', description: 'บาล์มสมุนไพรสูตรเย็น ซื้อกลับบ้าน', minutes: 0, price: 180, category: 'สินค้าปลีก', tint: '#e8efdf', commissionType: 'FIXED', commissionValue: 15 },
      { name: 'น้ำมันนวดอโรมา ขวดกลับบ้าน', description: 'กลิ่นตะไคร้หอม 120ml', minutes: 0, price: 320, category: 'สินค้าปลีก', tint: '#f2eadd', commissionType: 'FIXED', commissionValue: 25 },
      { name: 'ชาสมุนไพรมะตูม-ขิง (กล่อง)', description: 'บรรจุ 15 ซอง ชงดื่มผ่อนคลาย', minutes: 0, price: 150, category: 'สินค้าปลีก', tint: '#eee8e1', commissionType: 'FIXED', commissionValue: 10 },
    ],
  });

  // 3. Therapists & Rooms per branch
  const ariTherapists = await Promise.all(
    [
      ['พี่อ้อย', 'นวดไทย', 5, 1],
      ['พี่นิด', 'อโรมา', 4, 2],
      ['พี่แอน', 'นวดเท้า', 3, 3],
    ].map(([name, specialty, years, queueOrder]) =>
      prisma.therapist.create({
        data: { branchId: ari.id, name: name as string, specialty: specialty as string, years: years as number, queueOrder: queueOrder as number },
      }),
    ),
  );
  const thgTherapists = await Promise.all(
    [
      ['พี่ฟ้า', 'อโรมา', 6, 1],
      ['พี่บี', 'นวดไทย', 4, 2],
      ['พี่จอย', 'ประคบสมุนไพร', 5, 3],
    ].map(([name, specialty, years, queueOrder]) =>
      prisma.therapist.create({
        data: { branchId: thg.id, name: name as string, specialty: specialty as string, years: years as number, queueOrder: queueOrder as number },
      }),
    ),
  );

  await prisma.room.createMany({
    data: [
      ...['เตียง 01', 'เตียง 02', 'เตียง 03', 'เตียง 04'].map((name) => ({ branchId: ari.id, name })),
      ...['ห้อง VIP 01', 'ห้อง VIP 02', 'เตียง 01', 'เตียง 02'].map((name) => ({ branchId: thg.id, name })),
    ],
  });

  // 4. Demo Users (OWNER can switch all branches; others belong to a branch)
  const pw = (p: string) => bcrypt.hashSync(p, 10);
  await prisma.user.createMany({
    data: [
      { email: 'owner@lamun.local', name: 'เจ้าของร้าน', role: 'OWNER', branchId: null, passwordHash: pw('owner1234') },
      { email: 'manager@lamun.local', name: 'ผู้จัดการ (อารีย์)', role: 'MANAGER', branchId: ari.id, passwordHash: pw('manager1234') },
      { email: 'ploy@lamun.local', name: 'คุณพลอย (อารีย์)', role: 'STAFF', branchId: ari.id, passwordHash: pw('staff1234') },
      { email: 'mint@lamun.local', name: 'คุณมิ้นท์ (ทองหล่อ)', role: 'STAFF', branchId: thg.id, passwordHash: pw('staff1234') },
    ],
  });
  await prisma.user.create({
    data: { email: 'aoy@lamun.local', name: 'พี่อ้อย', role: 'THERAPIST', branchId: ari.id, passwordHash: pw('therapist1234'), therapistId: ariTherapists[0].id },
  });
  await prisma.user.create({
    data: { email: 'fah@lamun.local', name: 'พี่ฟ้า', role: 'THERAPIST', branchId: thg.id, passwordHash: pw('therapist1234'), therapistId: thgTherapists[0].id },
  });

  // 5. Shared Packages, Customers & Vouchers (redeemable at any branch)
  const thaiSvc = await prisma.service.findFirst({ where: { name: 'นวดไทย' } });
  const aromaSvc = await prisma.service.findFirst({ where: { name: 'นวดอโรมา' } });
  const p1 = await prisma.packagePlan.create({
    data: { name: 'แพ็กเกจนวดไทย 5 ครั้ง (แถม 1)', description: 'ใช้ได้ทุกสาขา นวดไทย 60 นาที รวม 6 ครั้ง อายุ 180 วัน', serviceId: thaiSvc?.id, quotaType: 'SESSIONS', totalQuota: 6, price: 1750, validDays: 180 },
  });
  const p2 = await prisma.packagePlan.create({
    data: { name: 'แพ็กเกจนวดอโรมา 5 ครั้ง', description: 'ใช้ได้ทุกสาขา นวดอโรมา 60 นาที 5 ครั้ง ประหยัด ฿350', serviceId: aromaSvc?.id, quotaType: 'SESSIONS', totalQuota: 5, price: 2900, validDays: 180 },
  });
  await prisma.packagePlan.create({
    data: { name: 'แพ็กเกจสะสมเวลา 600 นาที', description: 'ใช้ได้ทุกสาขา ทุกคอร์สนวด หักตามนาทีจริง อายุ 365 วัน', quotaType: 'MINUTES', totalQuota: 600, price: 3200, validDays: 365 },
  });

  const cust = await prisma.customer.create({
    data: { name: 'คุณศิริพร ใจดี', phone: '081-234-5678', member: true, notes: 'เน้นคอ บ่า ไหล่ น้ำหนักมือปานกลาง', allergies: 'แพ้น้ำมันกลิ่นยูคาลิปตัส' },
  });
  await prisma.customerPackage.createMany({
    data: [
      { customerId: cust.id, planId: p1.id, totalQuota: p1.totalQuota, remainingQuota: 4, expiresAt: new Date(Date.now() + 150 * 86_400_000) },
      { customerId: cust.id, planId: p2.id, totalQuota: p2.totalQuota, remainingQuota: 5, expiresAt: new Date(Date.now() + 180 * 86_400_000) },
    ],
  });
  await prisma.voucher.createMany({
    data: [
      { code: 'LAMUN500', initialValue: 500, remainingValue: 500, customerId: cust.id, note: 'บัตรของขวัญปีใหม่ (ใช้ได้ทุกสาขา)', expiresAt: new Date(Date.now() + 180 * 86_400_000) },
      { code: 'WELCOME200', initialValue: 200, remainingValue: 200, note: 'คูปองต้อนรับลูกค้าใหม่', expiresAt: new Date(Date.now() + 90 * 86_400_000) },
    ],
  });

  // 6. Per-branch Inventory
  const balmSvc = await prisma.service.findFirst({ where: { name: 'ยาหม่องสมุนไพรละมุน 50g' } });
  const oilRetailSvc = await prisma.service.findFirst({ where: { name: 'น้ำมันนวดอโรมา ขวดกลับบ้าน' } });
  const teaSvc = await prisma.service.findFirst({ where: { name: 'ชาสมุนไพรมะตูม-ขิง (กล่อง)' } });

  const seedInv = (branchId: number, mult = 1) => [
    { branchId, sku: 'RET-BALM50', name: 'ยาหม่องสมุนไพรละมุน 50g', kind: 'RETAIL', unit: 'กระปุก', stock: 24 * mult, minStock: 8, cost: 75, price: 180, serviceId: balmSvc?.id },
    { branchId, sku: 'RET-OIL120', name: 'น้ำมันนวดอโรมา ขวดกลับบ้าน 120ml', kind: 'RETAIL', unit: 'ขวด', stock: 6 * mult, minStock: 8, cost: 140, price: 320, serviceId: oilRetailSvc?.id },
    { branchId, sku: 'RET-TEA15', name: 'ชาสมุนไพรมะตูม-ขิง (กล่อง)', kind: 'RETAIL', unit: 'กล่อง', stock: 18 * mult, minStock: 5, cost: 65, price: 150, serviceId: teaSvc?.id },
    { branchId, sku: 'CON-AROMA1L', name: 'น้ำมันอโรมาเกรดสปา (แกลลอน 1 ลิตร)', kind: 'CONSUMABLE', unit: 'ขวด', stock: 4 * mult, minStock: 5, cost: 420, price: 0 },
    { branchId, sku: 'CON-HERBBALL', name: 'ลูกประคบสมุนไพรสด', kind: 'CONSUMABLE', unit: 'ลูก', stock: 12 * mult, minStock: 15, cost: 45, price: 0 },
    { branchId, sku: 'CON-TOWEL', name: 'ผ้าเช็ดตัวผืนใหญ่ (ซักพร้อมใช้)', kind: 'CONSUMABLE', unit: 'ผืน', stock: 45, minStock: 20, cost: 120, price: 0 },
    { branchId, sku: 'CON-UNIFORM', name: 'ชุดนวดไทยสำหรับลูกค้า (ฟรีไซส์)', kind: 'CONSUMABLE', unit: 'ชุด', stock: 30, minStock: 15, cost: 190, price: 0 },
  ];
  await prisma.inventoryItem.createMany({ data: [...seedInv(ari.id, 1), ...seedInv(thg.id, 1)] });

  await prisma.shopSetting.upsert({ where: { id: 1 }, update: {}, create: {} });

  // 7. Sample Monthly Operating Expenses for current month
  const curMonth = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 7);
  await prisma.monthlyExpense.createMany({
    data: [
      {
        branchId: ari.id,
        month: curMonth,
        waterUnits: 45,
        waterRate: 18,
        waterCost: 810,
        electricUnits: 1250,
        electricRate: 5.5,
        electricCost: 6875,
        staffWages: 32000,
        materialExtra: 4500,
        rentCost: 45000,
        otherCost: 3500,
        note: 'ค่าซักผ้าเช็ดตัว อินเทอร์เน็ต และค่าเช่าสาขาอารีย์',
      },
      {
        branchId: thg.id,
        month: curMonth,
        waterUnits: 52,
        waterRate: 18,
        waterCost: 936,
        electricUnits: 1600,
        electricRate: 6,
        electricCost: 9600,
        staffWages: 36000,
        materialExtra: 5800,
        rentCost: 65000,
        otherCost: 4200,
        note: 'ค่าเช่าและค่าสาธารณูปโภคสาขาทองหล่อ',
      },
    ],
  });

  await seedRealisticActivity();
  console.log('seeded 2 branches (ARI + THG) with live activity');
}

main().finally(() => prisma.$disconnect());
