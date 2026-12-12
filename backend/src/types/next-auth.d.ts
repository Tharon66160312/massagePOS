import type { Role } from '@/lib/roles';
import 'next-auth';
import 'next-auth/jwt';

declare module 'next-auth' {
  interface User {
    role: Role;
    branchId?: number | null;
  }
  interface Session {
    user: { id: string; name?: string | null; email?: string | null; role: Role; branchId?: number | null };
  }
}
declare module 'next-auth/jwt' {
  interface JWT {
    role?: Role;
    uid?: string;
    branchId?: number | null;
  }
}
