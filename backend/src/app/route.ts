import { NextResponse } from 'next/server';

export function GET() {
  return NextResponse.json({
    service: 'lamun-pos-backend',
    status: 'ok',
    docs: 'Health check at /api/health',
  });
}
