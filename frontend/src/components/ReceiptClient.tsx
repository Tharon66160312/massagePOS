'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { baht } from '@/lib/money';
import { PAY_LABEL, type PayMethod } from '@/lib/types';

export type ReceiptBillData = {
  id: number;
  billNo: string;
  status?: 'PAID' | 'HELD' | 'CANCELLED';
  createdAt: string;
  subtotal: number;
  discount: number;
  voucherAmount: number;
  total: number;
  tip: number;
  tipMethod: PayMethod | null;
  taxBuyerName: string | null;
  taxBuyerId: string | null;
  taxBuyerAddress: string | null;
  customer: { name: string; phone: string | null } | null;
  voucher: { code: string } | null;
  payments: { id: number; method: PayMethod; amount: number }[];
  items: {
    id: number;
    minutes: number;
    price: number;
    quotaUsed: number;
    service: { name: string };
    therapist: { name: string } | null;
    customerPackage: { remainingQuota: number; plan: { name: string; quotaType: 'SESSIONS' | 'MINUTES' } } | null;
  }[];
  shop?: {
    shopName: string;
    branchCode: string;
    taxId: string;
    address: string;
    phone: string;
    vatEnabled: boolean;
    vatIncluded: boolean;
    vatRate: number;
  };
};

export function ReceiptClient({ initialBill }: { initialBill: ReceiptBillData }) {
  const [bill, setBill] = useState(initialBill);
  const [mode, setMode] = useState<'80mm' | 'a4'>('80mm');
  const [buyer, setBuyer] = useState({
    taxBuyerName: bill.taxBuyerName ?? bill.customer?.name ?? '',
    taxBuyerId: bill.taxBuyerId ?? '',
    taxBuyerAddress: bill.taxBuyerAddress ?? '',
  });
  const [savedMsg, setSavedMsg] = useState('');

  const shop = bill.shop ?? {
    shopName: 'บริษัท ละมุน เวลเนส จำกัด (สาขาอารีย์)',
    branchCode: '00000',
    taxId: '0105569012345',
    address: '88/8 ซอยอารีย์ 2 แขวงสามเสนใน เขตพญาไท กรุงเทพมหานคร 10400',
    phone: '02-123-4567',
    vatEnabled: true,
    vatIncluded: true,
    vatRate: 7,
  };

  // VAT breakdown
  const vatRate = shop.vatEnabled ? shop.vatRate : 0;
  const vatAmount = vatRate > 0 ? Number(((bill.total * vatRate) / (100 + vatRate)).toFixed(2)) : 0;
  const beforeVat = Number((bill.total - vatAmount).toFixed(2));

  async function saveBuyerTax(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`/api/bills/${bill.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buyer),
    });
    if (res.ok) {
      setBill({ ...bill, ...buyer });
      setSavedMsg('บันทึกข้อมูลผู้ซื้อบนใบกำกับภาษีแล้ว');
      setTimeout(() => setSavedMsg(''), 2500);
    }
  }

  const row = { display: 'flex', justifyContent: 'space-between', gap: 8 } as const;

  return (
    <div className="min-h-screen bg-secondary py-6 print:bg-white print:py-0">
      {/* Top Action Bar (hidden when printing) */}
      {bill.status === 'CANCELLED' && (
        <div className="mx-auto mb-4 max-w-2xl rounded-lg border-2 border-red-600 bg-red-50 px-4 py-3 text-center text-sm font-bold text-red-700">
          ⚠️ เอกสารนี้ถูกยกเลิกแล้ว (VOID) — ไม่สามารถใช้เป็นหลักฐานการรับเงินหรือใบกำกับภาษีได้
        </div>
      )}
      <div className="mx-auto mb-6 max-w-2xl space-y-3 rounded-lg border border-line bg-surface p-4 print:hidden">
        <div className="flex items-center justify-between">
          <div className="flex gap-2">
            <button className={`chip !h-9 ${mode === '80mm' ? 'is-active' : ''}`} onClick={() => setMode('80mm')}>
              สลิปความร้อน 80mm (อย่างย่อ)
            </button>
            <button className={`chip !h-9 ${mode === 'a4' ? 'is-active' : ''}`} onClick={() => setMode('a4')}>
              ใบกำกับภาษีเต็มรูป (A4)
            </button>
          </div>
          <Button onClick={() => window.print()}>พิมพ์เอกสาร</Button>
        </div>

        {mode === 'a4' && (
          <form onSubmit={saveBuyerTax} className="grid grid-cols-6 gap-2 border-t border-line pt-3 text-xs">
            <label className="col-span-3 space-y-1 font-medium">
              ชื่อผู้ซื้อ / บริษัทลูกค้า
              <Input
                className="h-8 text-xs"
                placeholder="บริษัท ... จำกัด"
                value={buyer.taxBuyerName}
                onChange={(e) => setBuyer({ ...buyer, taxBuyerName: e.target.value })}
              />
            </label>
            <label className="col-span-2 space-y-1 font-medium">
              เลขประจำตัวผู้เสียภาษีผู้ซื้อ (13 หลัก)
              <Input
                className="h-8 text-xs"
                placeholder="01055XXXXXXXX"
                value={buyer.taxBuyerId}
                onChange={(e) => setBuyer({ ...buyer, taxBuyerId: e.target.value })}
              />
            </label>
            <div className="flex items-end">
              <Button type="submit" size="sm" variant="secondary" className="w-full">
                บันทึกผู้ซื้อ
              </Button>
            </div>
            <label className="col-span-6 space-y-1 font-medium">
              ที่อยู่ผู้ซื้อสำหรับออกใบกำกับภาษีเต็มรูป
              <Input
                className="h-8 text-xs"
                placeholder="เลขที่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด รหัสไปรษณีย์"
                value={buyer.taxBuyerAddress}
                onChange={(e) => setBuyer({ ...buyer, taxBuyerAddress: e.target.value })}
              />
            </label>
            {savedMsg && <p className="col-span-6 text-primary font-medium">{savedMsg}</p>}
          </form>
        )}
      </div>

      {mode === '80mm' ? (
        <div style={{ width: '80mm', margin: '0 auto', padding: '8mm 4mm', fontSize: 12, color: '#000', background: '#fff' }}>
          <style>{`@page { size: 80mm auto; margin: 0 } @media print { body { background: #fff } }`}</style>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 20, fontWeight: 600 }}>ละมุน</div>
            <div>{shop.shopName}</div>
            {shop.vatEnabled && <div style={{ fontSize: 11 }}>TAX ID: {shop.taxId} (สาขา {shop.branchCode})</div>}
            <div style={{ marginTop: 6, fontWeight: 600 }}>
              {shop.vatEnabled ? 'ใบเสร็จรับเงิน / ใบกำกับภาษีอย่างย่อ' : 'ใบเสร็จรับเงิน'}
            </div>
          </div>
          <hr style={{ margin: '8px 0', borderTop: '1px dashed #000' }} />
          <div style={row}><span>เลขที่</span><span>{bill.billNo}</span></div>
          <div style={row}>
            <span>วันที่</span>
            <span>{new Date(bill.createdAt).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'short', timeStyle: 'short' })}</span>
          </div>
          {bill.customer && <div style={row}><span>ลูกค้า</span><span>{bill.customer.name}</span></div>}
          <hr style={{ margin: '8px 0', borderTop: '1px dashed #000' }} />
          {bill.items.map((it) => (
            <div key={it.id} style={{ marginBottom: 4 }}>
              <div style={row}>
                <span>{it.service.name}{it.minutes ? ` ${it.minutes} นาที` : ''}</span>
                <span>{it.customerPackage ? 'ตัดแพ็กเกจ' : baht(it.price)}</span>
              </div>
              {it.customerPackage && (
                <div style={{ color: '#285C48', fontSize: 11 }}>
                  ใช้สิทธิ์: {it.customerPackage.plan.name} (-{it.quotaUsed}{' '}
                  {it.customerPackage.plan.quotaType === 'MINUTES' ? 'นาที' : 'ครั้ง'} · คงเหลือ {it.customerPackage.remainingQuota})
                </div>
              )}
              {it.therapist && <div style={{ color: '#444', fontSize: 11 }}>หมอนวด: {it.therapist.name}</div>}
            </div>
          ))}
          <hr style={{ margin: '8px 0', borderTop: '1px dashed #000' }} />
          <div style={row}><span>รวมค่าบริการ</span><span>{baht(bill.subtotal)}</span></div>
          {bill.discount > 0 && <div style={row}><span>ส่วนลด</span><span>-{baht(bill.discount)}</span></div>}
          {bill.voucherAmount > 0 && (
            <div style={row}>
              <span>บัตรกำนัล ({bill.voucher?.code})</span>
              <span>-{baht(bill.voucherAmount)}</span>
            </div>
          )}
          {shop.vatEnabled && (
            <>
              <div style={{ ...row, fontSize: 11, color: '#333' }}><span>มูลค่าก่อนภาษี</span><span>{baht(beforeVat)}</span></div>
              <div style={{ ...row, fontSize: 11, color: '#333' }}><span>ภาษีมูลค่าเพิ่ม {shop.vatRate}%</span><span>{baht(vatAmount)}</span></div>
            </>
          )}
          <div style={{ ...row, fontWeight: 600, fontSize: 15 }}><span>ยอดสุทธิ</span><span>{baht(bill.total)}</span></div>
          {bill.payments.map((p) => (
            <div key={p.id} style={row}><span>ชำระ{PAY_LABEL[p.method]}</span><span>{baht(p.amount)}</span></div>
          ))}
          {bill.tip > 0 && <div style={row}><span>ทิป ({bill.tipMethod ? PAY_LABEL[bill.tipMethod] : ''})</span><span>{baht(bill.tip)}</span></div>}
          <hr style={{ margin: '8px 0', borderTop: '1px dashed #000' }} />
          <div style={{ textAlign: 'center' }}>ขอบคุณที่ใช้บริการ</div>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl rounded-lg border border-line bg-white p-10 text-sm text-black print:border-0">
          <style>{`@page { size: A4; margin: 12mm } @media print { body { background: #fff } }`}</style>
          <div className="flex items-start justify-between border-b border-gray-300 pb-4">
            <div>
              <div className="text-2xl font-semibold text-primary">ละมุน (LAMUN MASSAGE)</div>
              <div className="mt-1 font-semibold">{shop.shopName}</div>
              <div className="text-xs text-gray-600">{shop.address}</div>
              <div className="text-xs text-gray-600">
                เลขประจำตัวผู้เสียภาษีอากร: <strong>{shop.taxId}</strong> (สาขาที่ {shop.branchCode}) · โทร {shop.phone}
              </div>
            </div>
            <div className="text-right">
              <div className="text-base font-semibold">
                {shop.vatEnabled ? 'ใบเสร็จรับเงิน / ใบกำกับภาษี' : 'ใบเสร็จรับเงิน'}
              </div>
              <div className="text-xs text-gray-500">ต้นฉบับ (Original)</div>
              <div className="mt-2 text-xs">
                <div>เลขที่เอกสาร: <strong>{bill.billNo}</strong></div>
                <div>
                  วันที่: {new Date(bill.createdAt).toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'long' })}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded border border-gray-200 bg-gray-50 p-3 text-xs">
            <div className="font-semibold">นามผู้ซื้อ / ลูกค้า: {buyer.taxBuyerName || bill.customer?.name || 'ลูกค้าทั่วไป'}</div>
            {buyer.taxBuyerId && <div>เลขประจำตัวผู้เสียภาษีผู้ซื้อ: <strong>{buyer.taxBuyerId}</strong></div>}
            {buyer.taxBuyerAddress && <div>ที่อยู่: {buyer.taxBuyerAddress}</div>}
          </div>

          <table className="mt-5 w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b-2 border-gray-300 text-xs text-gray-600">
                <th className="py-2">#</th>
                <th>รายการบริการ / สินค้า</th>
                <th className="text-right">ระยะเวลา</th>
                <th className="text-right">จำนวนเงิน</th>
              </tr>
            </thead>
            <tbody>
              {bill.items.map((it, idx) => (
                <tr key={it.id} className="border-b border-gray-200">
                  <td className="py-2.5 text-gray-500">{idx + 1}</td>
                  <td>
                    <div className="font-medium">{it.service.name}</div>
                    {it.customerPackage && (
                      <div className="text-xs text-primary">
                        ใช้สิทธิ์แพ็กเกจ: {it.customerPackage.plan.name} (-{it.quotaUsed})
                      </div>
                    )}
                  </td>
                  <td className="text-right text-gray-600">{it.minutes ? `${it.minutes} นาที` : '1 รายการ'}</td>
                  <td className="text-right tabular-nums">{baht(it.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-5 flex justify-end">
            <div className="w-72 space-y-1.5 text-sm">
              <div className="flex justify-between"><span>รวมเป็นเงิน</span><span>{baht(bill.subtotal)}</span></div>
              {bill.discount > 0 && <div className="flex justify-between"><span>หักส่วนลด</span><span>-{baht(bill.discount)}</span></div>}
              {bill.voucherAmount > 0 && (
                <div className="flex justify-between">
                  <span>หักบัตรกำนัล ({bill.voucher?.code})</span>
                  <span>-{baht(bill.voucherAmount)}</span>
                </div>
              )}
              {shop.vatEnabled && (
                <>
                  <div className="flex justify-between border-t border-gray-200 pt-1 text-xs text-gray-600">
                    <span>มูลค่าสินค้า/บริการก่อนภาษี</span>
                    <span>{baht(beforeVat)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-gray-600">
                    <span>ภาษีมูลค่าเพิ่ม (VAT {shop.vatRate}%)</span>
                    <span>{baht(vatAmount)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between border-t-2 border-gray-800 pt-2 text-base font-semibold">
                <span>จำนวนเงินรวมทั้งสิ้น</span>
                <span>{baht(bill.total)}</span>
              </div>
            </div>
          </div>

          <div className="mt-12 grid grid-cols-2 gap-8 border-t border-gray-200 pt-6 text-center text-xs text-gray-600">
            <div>
              <div className="mx-auto mt-6 w-44 border-b border-gray-400" />
              <div className="mt-1">ผู้รับเงิน / ผู้ออกใบกำกับภาษี</div>
            </div>
            <div>
              <div className="mx-auto mt-6 w-44 border-b border-gray-400" />
              <div className="mt-1">ผู้รับบริการ / ลูกค้า</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
