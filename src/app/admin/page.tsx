'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { GrievanceRecord } from '@/types/grievance';
import { getSla, normalizeStatus, type Status } from '@/lib/format';
import { useNow } from '@/lib/useNow';
import SlaClock from '@/components/SlaClock';
import Thumb from '@/components/Thumb';
import { StatusChip } from '@/components/Ledger';

const KEY = 'cp_admin_key';

export default function AdminPage() {
  const now = useNow(30000);
  const [key, setKey] = useState('');
  const [authed, setAuthed] = useState(false);
  const [canWrite, setCanWrite] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reports, setReports] = useState<GrievanceRecord[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const call = useCallback(async (k: string, body: object) => {
    const res = await fetch('/api/admin/status', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-key': k }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Request failed.');
    return json;
  }, []);

  const load = useCallback(async () => {
    const { data } = await supabase.from('grievances').select('*').order('created_at', { ascending: false }).limit(300);
    if (data) setReports(data as GrievanceRecord[]);
  }, []);

  const signIn = useCallback(
    async (k: string) => {
      setError(null);
      try {
        const out = await call(k, { verify: true });
        setCanWrite(Boolean(out.canWrite));
        setAuthed(true);
        sessionStorage.setItem(KEY, k);
        load();
      } catch (e) {
        setAuthed(false);
        sessionStorage.removeItem(KEY);
        setError(e instanceof Error ? e.message : 'Could not sign in.');
      }
    },
    [call, load]
  );

  useEffect(() => {
    const saved = sessionStorage.getItem(KEY);
    if (saved) {
      setKey(saved);
      signIn(saved);
    }
  }, [signIn]);

  const update = async (id: string, status: Status) => {
    setBusy(id + status);
    setError(null);
    try {
      const out = await call(key, { id, status, note: notes[id] ?? '' });
      setReports((prev) => prev.map((r) => (r.id === id ? { ...r, ...out.grievance } : r)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed.');
    } finally {
      setBusy(null);
    }
  };

  const queue = useMemo(
    () =>
      reports
        .filter((r) => normalizeStatus(r.status) !== 'RESOLVED')
        .sort((a, b) => getSla(a, now).remainingMs - getSla(b, now).remainingMs),
    [reports, now]
  );

  const input = 'w-full rounded border border-line bg-surface px-3.5 py-2.5 text-[15px] focus:border-sign focus:outline-none';

  return (
    <main className="mx-auto min-h-screen max-w-[980px] px-5 py-10 sm:px-8">
      <a href="/" className="text-[14px] font-semibold text-sign underline underline-offset-2">Back to the public ledger</a>
      <h1 className="mt-4 font-display text-4xl font-extrabold">Authority console</h1>
      <p className="mt-2 max-w-[60ch] text-[15px] text-muted">
        For department officers. Acknowledge a report or mark it resolved, with a note that appears on the public record. Reports closest to their deadline come first.
      </p>

      {!authed ? (
        <form
          onSubmit={(e) => { e.preventDefault(); signIn(key); }}
          className="mt-8 max-w-md space-y-3 rounded-md border border-line bg-surface p-5"
        >
          <label htmlFor="key" className="block text-[15px] font-semibold">Access key</label>
          <input id="key" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} className={input} />
          {error && <p role="alert" className="text-[14px] text-danger">{error}</p>}
          <button type="submit" className="w-full rounded bg-caution px-4 py-3 font-bold text-on-caution hover:brightness-95">Open console</button>
        </form>
      ) : (
        <>
          {!canWrite && (
            <p role="alert" className="mt-6 rounded border border-warn/60 bg-warn/10 px-4 py-3 text-[14px]">
              <strong>Read-only.</strong> Set SUPABASE_SERVICE_ROLE_KEY on the server to let this console change statuses.
            </p>
          )}
          {error && <p role="alert" className="mt-4 text-[14px] text-danger">{error}</p>}
          <p className="mt-6 text-[14px] text-muted">{queue.length} open reports</p>
          <ul className="mt-3 space-y-4">
            {queue.map((g) => (
              <li key={g.id} className="rounded-md border border-line bg-surface p-4">
                <div className="flex gap-4">
                  <Thumb src={g.image_url} category={g.category} alt={`Photo: ${g.title}`} className="h-20 w-28 shrink-0 rounded-[3px]" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-xl font-bold">{g.title}</h2>
                      <StatusChip status={g.status} />
                    </div>
                    <p className="truncate text-[14px] text-muted">{g.responsible_department} · {g.address_display}</p>
                    <div className="mt-2 max-w-sm"><SlaClock record={g} now={now} /></div>
                  </div>
                </div>
                <label htmlFor={`n-${g.id}`} className="sr-only">Note for the public record</label>
                <input id={`n-${g.id}`} className={`${input} mt-3`} placeholder="Note for the public record (optional)" maxLength={500} value={notes[g.id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [g.id]: e.target.value }))} />
                <div className="mt-3 flex flex-wrap gap-2">
                  {normalizeStatus(g.status) === 'OPEN' && (
                    <button type="button" disabled={!canWrite || busy !== null} onClick={() => update(g.id, 'IN_PROGRESS')} className="flex items-center gap-2 rounded border border-sign px-4 py-2 text-[14px] font-semibold text-sign hover:bg-raised disabled:opacity-50">
                      {busy === g.id + 'IN_PROGRESS' && <LoaderCircle className="h-4 w-4 animate-spin" />} Mark under review
                    </button>
                  )}
                  <button type="button" disabled={!canWrite || busy !== null} onClick={() => update(g.id, 'RESOLVED')} className="flex items-center gap-2 rounded bg-ok px-4 py-2 text-[14px] font-semibold text-white hover:brightness-110 disabled:opacity-50">
                    {busy === g.id + 'RESOLVED' && <LoaderCircle className="h-4 w-4 animate-spin" />} Mark resolved
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
