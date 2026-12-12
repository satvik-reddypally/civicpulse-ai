import { NextRequest, NextResponse } from 'next/server';
import { getServerClient } from '@/lib/supabase-server';
import { addSupport } from '@/lib/support';
import { clientIp, rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers);
  const limit = rateLimit(`support:${ip}`, 30, 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: 'Slow down a little and try again.' }, { status: 429 });
  }

  try {
    const { id } = await req.json();
    if (typeof id !== 'string' || !UUID.test(id)) {
      return NextResponse.json({ error: 'Missing or invalid report id.' }, { status: 400 });
    }
    const deviceId = (req.headers.get('x-device-id') || '').slice(0, 80);
    const result = await addSupport(getServerClient(), id, deviceId || ip);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ grievance: result.grievance, counted: result.counted });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Could not add your support.' }, { status: 500 });
  }
}
