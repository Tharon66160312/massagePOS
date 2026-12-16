import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { Sidebar } from '@/components/Sidebar';
import { BranchProvider } from '@/components/BranchProvider';
import { QueueAlertBar } from '@/components/QueueAlertBar';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect('/login');
  return (
    <BranchProvider role={session.user.role} userBranchId={session.user.branchId ?? null}>
      <div className="app">
        <Sidebar name={session.user.name ?? ''} role={session.user.role} />
        <QueueAlertBar />
        {children}
      </div>
    </BranchProvider>
  );
}
