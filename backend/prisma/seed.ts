import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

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
    } else {
      console.log('already seeded');
    }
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
  console.log('seeded 2 branches (ARI + THG)');
}

main().finally(() => prisma.$disconnect());
