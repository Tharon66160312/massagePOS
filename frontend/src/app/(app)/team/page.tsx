import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { TeamAdminView } from '@/components/TeamAdminView';

export default async function TeamAdminPage() {
  const session = await getServerSession(authOptions);
  return <TeamAdminView currentRole={session?.user.role ?? 'MANAGER'} />;
}
