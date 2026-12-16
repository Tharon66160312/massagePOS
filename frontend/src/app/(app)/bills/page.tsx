import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { BillsHistoryView } from '@/components/BillsHistoryView';

export default async function BillsPage() {
  const session = await getServerSession(authOptions);
  return <BillsHistoryView role={session!.user.role} />;
}
