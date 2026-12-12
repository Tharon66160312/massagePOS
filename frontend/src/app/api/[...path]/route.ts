import { getServerSession } from 'next-auth';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const BACKEND_URL = () => (process.env.BACKEND_URL || 'http://localhost:3001').replace(/\/$/, '');

async function proxy(req: Request, { params }: { params: { path: string[] } }) {
  const url = new URL(req.url);
  const target = `${BACKEND_URL()}/api/${params.path.join('/')}${url.search}`;

  const session = await getServerSession(authOptions);
  const outHeaders = new Headers();

  const contentType = req.headers.get('content-type');
  if (contentType) outHeaders.set('content-type', contentType);

  // Forward verified user identity + shared secret so backend RBAC works across domains (e.g. Vercel)
  if (session?.user) {
    outHeaders.set('x-internal-secret', process.env.NEXTAUTH_SECRET ?? '');
    outHeaders.set('x-user-id', session.user.id);
    outHeaders.set('x-user-role', session.user.role);
    outHeaders.set('x-user-name', encodeURIComponent(session.user.name ?? ''));
    if (session.user.branchId) outHeaders.set('x-user-branch-id', String(session.user.branchId));
  }

  // Forward active branch selection cookie for OWNER branch switching
  const branchCookie = cookies().get('lamun_branch')?.value;
  if (branchCookie) outHeaders.set('x-branch-id', branchCookie);

  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const body = hasBody ? await req.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers: outHeaders,
      body,
      cache: 'no-store',
    });

    const resHeaders = new Headers();
    const resType = upstream.headers.get('content-type');
    if (resType) resHeaders.set('content-type', resType);

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: resHeaders,
    });
  } catch {
    return NextResponse.json({ error: 'ไม่สามารถเชื่อมต่อ Backend API ได้' }, { status: 502 });
  }
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE };
