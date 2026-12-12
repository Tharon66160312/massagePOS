import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { ReceiptClient, type ReceiptBillData } from '@/components/ReceiptClient';

export const dynamic = 'force-dynamic';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3001';

/** 80mm thermal slip & Full A4 Tax Invoice page fetched from the backend API. */
export default async function ReceiptPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  const res = await fetch(`${BACKEND_URL}/api/bills/${encodeURIComponent(params.id)}`, {
    headers: {
      'x-internal-secret': process.env.NEXTAUTH_SECRET ?? '',
      'x-user-role': session?.user?.role ?? 'STAFF',
      'x-user-id': session?.user?.id ?? '',
      ...(session?.user?.branchId ? { 'x-user-branch-id': String(session.user.branchId) } : {}),
    },
    cache: 'no-store',
  }).catch(() => null);

  if (!res || !res.ok) notFound();
  const bill: ReceiptBillData = await res.json();
  return <ReceiptClient initialBill={bill} />;
}
