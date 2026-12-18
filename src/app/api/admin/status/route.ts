import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { getServerClient, hasServiceRole } from '@/lib/supabase-server';
import { clientIp, rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED'];

function keyMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Authority console endpoint. Protected by a shared ADMIN_API_KEY so a department officer (or a
 * demo reviewer) can acknowledge and resolve reports. Public visitors cannot change a status.
 */
export async function POST(req: NextRequest) {
  const expected = process.env.ADMIN_API_KEY;
  if (!expected) {
    return NextResponse.json({ error: 'The authority console is disabled. Set ADMIN_API_KEY to enable it.' }, { status: 503 });
  }
  const limit = rateLimit(`admin:${clientIp(req.headers)}`, 20, 5 * 60 * 1000);
  if (!limit.ok) return NextResponse.json({ error: 'Too many attempts. Wait a few minutes.' }, { status: 429 });

  const given = req.headers.get('x-admin-key') || '';
  if (!keyMatches(given, expected)) {
    return NextResponse.json({ error: 'That access key is not valid.' }, { status: 401 });
  }

  try {
    const body = await req.json();
    if (body?.verify) {
      // Shown only to a signed-in officer, so the database's own message is safe and useful here.
      const { error: columnError } = await getServerClient().from('grievances').select('resolution_note, resolved_at').limit(1);
      return NextResponse.json({
        ok: true,
        canWrite: hasServiceRole(),
        noteColumns: !columnError,
        schemaError: columnError?.message ?? null,
      });
    }

    const { id, status, note, clearNote } = body ?? {};
    if (typeof id !== 'string' || !UUID.test(id) || !STATUSES.includes(status)) {
      return NextResponse.json({ error: 'Send a valid report id and status.' }, { status: 400 });
    }
    const cleanNote = typeof note === 'string' ? note.replace(/\s+/g, ' ').trim().slice(0, 500) : '';
    const db = getServerClient();

    const { data: existing } = await db.from('grievances').select('status, resolved_at').eq('id', id).single();

    // An empty note box leaves the saved note alone. Only an explicit "clear" removes it.
    const full: Record<string, unknown> = {
      status,
      resolved_at: status === 'RESOLVED' ? (existing?.status === 'RESOLVED' && existing?.resolved_at) || new Date().toISOString() : null,
    };
    const touchesNote = cleanNote.length > 0 || clearNote === true;
    if (touchesNote) full.resolution_note = cleanNote || null;

    let noteSaved: boolean | null = touchesNote ? true : null;
    let noteError: string | null = null;
    let { data, error } = await db.from('grievances').update(full).eq('id', id).select().single();
    if (error && /resolution_note|resolved_at|column/i.test(error.message)) {
      // The migration adding the accountability columns has not been applied yet: update status only.
      noteSaved = touchesNote ? false : null;
      noteError = error.message;
      ({ data, error } = await db.from('grievances').update({ status }).eq('id', id).select().single());
    }
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ grievance: data, noteSaved, noteError });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Update failed.' }, { status: 500 });
  }
}
