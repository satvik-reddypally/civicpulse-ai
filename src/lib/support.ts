import { createHash } from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

export type SupportResult =
  | { ok: true; counted: boolean; grievance: Record<string, unknown> }
  | { ok: false; status: number; error: string };

function voterHash(voter: string): string {
  return createHash('sha256')
    .update(`${process.env.VOTE_SALT || 'civicpulse'}:${voter}`)
    .digest('hex')
    .slice(0, 40);
}

/** Postgres / PostgREST codes meaning "that table or function is not there yet". */
function isMissingObject(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return ['42P01', '42883', 'PGRST205', 'PGRST202'].includes(String(err.code)) || /does not exist|schema cache/i.test(err.message || '');
}

/**
 * Adds one supporter to a report. Each voter (an anonymous device id, or an IP as fallback) can
 * support a report once. Works before and after the hardening migration is applied.
 */
export async function addSupport(db: SupabaseClient, id: string, voter: string): Promise<SupportResult> {
  const { data: existing, error: fetchErr } = await db.from('grievances').select('*').eq('id', id).single();
  if (fetchErr || !existing) return { ok: false, status: 404, error: 'Report not found.' };

  const { error: voteErr } = await db.from('grievance_votes').insert({ grievance_id: id, voter_hash: voterHash(voter) });
  if (voteErr) {
    if (voteErr.code === '23505') return { ok: true, counted: false, grievance: existing };
    if (!isMissingObject(voteErr)) return { ok: false, status: 500, error: voteErr.message };
    // grievance_votes does not exist yet: fall through to the legacy, non-deduplicated increment.
  }

  const rpc = await db.rpc('increment_upvotes', { gid: id });
  if (!rpc.error) {
    const { data: fresh } = await db.from('grievances').select('*').eq('id', id).single();
    return { ok: true, counted: true, grievance: fresh ?? existing };
  }

  const { data: updated, error: updErr } = await db
    .from('grievances')
    .update({ upvotes: (Number(existing.upvotes) || 1) + 1 })
    .eq('id', id)
    .select()
    .single();
  if (updErr) return { ok: false, status: 500, error: updErr.message };
  return { ok: true, counted: true, grievance: updated };
}
