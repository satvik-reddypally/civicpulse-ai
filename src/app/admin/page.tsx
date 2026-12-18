'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Check, Copy, LoaderCircle, Lock, LogOut, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { GrievanceRecord } from '@/types/grievance';
import { getSla, normalizeStatus, PRIORITY_META, priorityOf, timeAgo, type Status } from '@/lib/format';
import { useNow } from '@/lib/useNow';
import SlaClock from '@/components/SlaClock';
import Thumb from '@/components/Thumb';
import { StatusChip } from '@/components/Ledger';
import { Mark } from '@/components/SiteHeader';

const KEY = 'cp_admin_key';

const NOTE_COLUMNS_SQL = `alter table public.grievances add column if not exists resolution_note text;
alter table public.grievances add column if not exists resolved_at timestamptz;
notify pgrst, 'reload schema';`;
type Tab = 'action' | 'resolved' | 'all';

const input =
  'w-full rounded border border-line bg-surface px-4 py-3 text-[15px] text-ink placeholder:text-muted/80 focus:border-sign focus:outline-none';

export default function AdminPage() {
  const now = useNow(30000);
  const [key, setKey] = useState('');
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(false);
  const [canWrite, setCanWrite] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reports, setReports] = useState<GrievanceRecord[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [noteColumns, setNoteColumns] = useState<boolean | null>(null);
  const [schemaError, setSchemaError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [tab, setTab] = useState<Tab>('action');
  const [q, setQ] = useState('');

  const call = useCallback(async (k: string, body: object) => {
    const res = await fetch('/api/admin/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-key': k },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Request failed.');
    return json;
  }, []);

  const load = useCallback(async () => {
    const { data } = await supabase.from('grievances').select('*').order('created_at', { ascending: false }).limit(300);
    if (data) setReports(data as GrievanceRecord[]);
  }, []);

  const say = useCallback((ok: boolean, text: string) => {
    setToast({ ok, text });
    window.setTimeout(() => setToast(null), ok ? 4000 : 9000);
  }, []);

  const signIn = useCallback(
    async (k: string) => {
      setError(null);
      setChecking(true);
      try {
        const out = await call(k, { verify: true });
        setCanWrite(Boolean(out.canWrite));
        setNoteColumns(out.noteColumns !== false);
        setSchemaError(out.schemaError ?? null);
        setAuthed(true);
        sessionStorage.setItem(KEY, k);
        load();
      } catch (e) {
        setAuthed(false);
        sessionStorage.removeItem(KEY);
        setError(e instanceof Error ? e.message : 'Could not sign in.');
      } finally {
        setChecking(false);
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

  const signOut = () => {
    sessionStorage.removeItem(KEY);
    setAuthed(false);
    setKey('');
    setReports([]);
  };

  const noteFor = (g: GrievanceRecord) => notes[g.id] ?? g.resolution_note ?? '';

  const update = async (g: GrievanceRecord, status: Status, label: string) => {
    setBusy(g.id + label);
    try {
      const out = await call(key, { id: g.id, status, note: noteFor(g) });
      setReports((prev) => prev.map((r) => (r.id === g.id ? { ...r, ...out.grievance } : r)));
      setNotes((n) => {
        const copy = { ...n };
        delete copy[g.id];
        return copy;
      });
      if (out.noteSaved === false) {
        setNoteColumns(false);
        setSchemaError(out.noteError ?? null);
        say(false, 'The status was updated, but the note was not saved. See the setup box at the top of this page.');
      } else {
        say(true, out.noteSaved ? 'Saved. The note is now public on the ledger and the report page.' : 'Saved.');
      }
    } catch (e) {
      say(false, e instanceof Error ? e.message : 'Update failed.');
    } finally {
      setBusy(null);
    }
  };

  const copySql = async () => {
    try {
      await navigator.clipboard.writeText(NOTE_COLUMNS_SQL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable: the SQL is visible to select by hand */
    }
  };

  const stats = useMemo(() => {
    let open = 0, review = 0, resolved = 0, overdue = 0;
    for (const r of reports) {
      const s = normalizeStatus(r.status);
      if (s === 'RESOLVED') resolved += 1;
      else {
        if (s === 'IN_PROGRESS') review += 1;
        else open += 1;
        if (getSla(r, now).state === 'overdue') overdue += 1;
      }
    }
    return { open, review, resolved, overdue, needsAction: open + review };
  }, [reports, now]);

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    return reports
      .filter((r) => {
        const s = normalizeStatus(r.status);
        if (tab === 'action' && s === 'RESOLVED') return false;
        if (tab === 'resolved' && s !== 'RESOLVED') return false;
        if (term && !`${r.title} ${r.responsible_department} ${r.address_display} ${r.category}`.toLowerCase().includes(term)) return false;
        return true;
      })
      .sort((a, b) => {
        if (tab === 'resolved') return Date.parse(b.resolved_at || b.created_at) - Date.parse(a.resolved_at || a.created_at);
        return getSla(a, now).remainingMs - getSla(b, now).remainingMs;
      });
  }, [reports, tab, q, now]);

  const tabBtn = (id: Tab, label: string, count: number) => (
    <button
      type="button"
      onClick={() => setTab(id)}
      aria-pressed={tab === id}
      className={`rounded px-4 py-2 text-[15px] font-semibold ${tab === id ? 'bg-ink text-paper' : 'text-muted hover:bg-raised hover:text-ink'}`}
    >
      {label} <span className="tnum opacity-80">({count})</span>
    </button>
  );

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex h-16 max-w-[1640px] items-center justify-between gap-4 px-5 sm:px-10">
          <a href="/" className="flex items-center gap-3" aria-label="CivicPulse AI public site">
            <Mark />
            <span className="whitespace-nowrap font-display text-[20px] font-extrabold leading-none sm:text-[22px]">CivicPulse AI</span>
            <span className="hidden rounded-[3px] border border-line px-2 py-0.5 text-[13px] font-semibold text-muted sm:inline">Authority console</span>
          </a>
          <div className="flex items-center gap-2">
            <a href="/" className="hidden whitespace-nowrap rounded px-3 py-2 text-[15px] font-medium text-muted hover:text-ink sm:block">Public ledger</a>
            {authed && (
              <button type="button" onClick={signOut} className="flex items-center gap-2 whitespace-nowrap rounded border border-line bg-surface px-3.5 py-2 text-[14px] font-semibold hover:bg-raised">
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            )}
          </div>
        </div>
      </header>

      {!authed ? (
        <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-[1640px] items-center justify-center px-5 py-12 sm:px-10">
          <form
            onSubmit={(e) => { e.preventDefault(); signIn(key); }}
            className="w-full max-w-[480px] rounded-md border border-line bg-surface p-7 shadow-sm sm:p-10"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sign-deep text-white">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="mt-5 font-display text-3xl font-extrabold">Authority console</h1>
            <p className="mt-2 text-[15px] text-muted">
              For department officers. Acknowledge reports and mark them resolved, with a note that appears on the public record.
            </p>

            <label htmlFor="key" className="mt-7 block text-[15px] font-semibold">Access key</label>
            <input
              id="key"
              type="password"
              autoComplete="off"
              autoFocus
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="Enter your access key"
              className={`${input} mt-2 h-12`}
            />
            {error && <p role="alert" className="mt-3 text-[14px] text-danger">{error}</p>}
            <button
              type="submit"
              disabled={checking || !key}
              className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded bg-caution px-4 text-base font-bold text-on-caution hover:brightness-95 disabled:opacity-60"
            >
              {checking && <LoaderCircle className="h-5 w-5 animate-spin" />} Open console
            </button>
            <p className="mt-5 text-[13px] text-muted">Not an officer? <a href="/" className="font-semibold text-sign underline underline-offset-2">Go to the public ledger</a>.</p>
          </form>
        </main>
      ) : (
        <main className="mx-auto max-w-[1640px] px-5 py-10 sm:px-10">
          <h1 className="font-display text-3xl font-extrabold sm:text-4xl">Authority console</h1>
          <p className="mt-2 max-w-[68ch] text-[15px] text-muted">
            Acknowledge a report or mark it resolved. The note you write is public: it appears on the report and in the public ledger. Reports closest to their deadline come first.
          </p>

          {!canWrite && (
            <p role="alert" className="mt-6 rounded border border-warn/60 bg-warn/10 px-4 py-3 text-[14.5px]">
              <strong>Read-only.</strong> Set SUPABASE_SERVICE_ROLE_KEY on the server to let this console change statuses.
            </p>
          )}

          {noteColumns === false && (
            <div role="alert" className="mt-6 rounded-md border border-warn/60 bg-warn/10 p-5">
              <p className="text-[16px] font-semibold">Public notes cannot be saved yet</p>
              <p className="mt-1 max-w-[80ch] text-[14.5px]">
                The database is missing the columns that store notes, or it is still using an old copy of its schema. In Supabase, open <strong>SQL Editor</strong>, run the lines below once, then reload this page.
              </p>
              <pre className="mt-3 overflow-x-auto rounded border border-line bg-surface p-4 text-[13px] leading-relaxed">{NOTE_COLUMNS_SQL}</pre>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button type="button" onClick={copySql} className="flex items-center gap-2 rounded border border-line bg-surface px-3.5 py-2 text-[14px] font-semibold hover:bg-raised">
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? 'Copied' : 'Copy SQL'}
                </button>
                {schemaError && <span className="text-[13px] text-muted [overflow-wrap:anywhere]">The database said: {schemaError}</span>}
              </div>
            </div>
          )}

          <dl className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { label: 'Waiting for action', value: stats.needsAction, tone: '' },
              { label: 'Past deadline', value: stats.overdue, tone: stats.overdue ? 'text-danger' : '' },
              { label: 'Under review', value: stats.review, tone: '' },
              { label: 'Resolved', value: stats.resolved, tone: 'text-ok' },
            ].map((t) => (
              <div key={t.label} className="rounded-md border border-line bg-surface px-5 py-4">
                <dt className="text-[14px] text-muted">{t.label}</dt>
                <dd className={`mt-1 font-display text-4xl font-extrabold tnum ${t.tone}`}>{t.value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-1.5 rounded-md border border-line bg-surface p-1.5" role="group" aria-label="Filter reports">
              {tabBtn('action', 'Needs action', stats.needsAction)}
              {tabBtn('resolved', 'Resolved', stats.resolved)}
              {tabBtn('all', 'All', reports.length)}
            </div>
            <div className="relative w-full sm:w-[340px]">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <label htmlFor="aq" className="sr-only">Search reports</label>
              <input id="aq" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, place or department" className={`${input} py-2.5 pl-10`} />
            </div>
          </div>

          {error && <p role="alert" className="mt-4 text-[14px] text-danger">{error}</p>}

          {visible.length === 0 ? (
            <div className="mt-6 rounded-md border border-dashed border-line px-6 py-16 text-center">
              <p className="font-display text-xl font-bold">{tab === 'action' ? 'Nothing is waiting for action' : 'No reports here'}</p>
              <p className="mt-1 text-[15px] text-muted">{tab === 'action' ? 'Every report has been resolved. New reports will appear here.' : 'Try another tab or clear the search.'}</p>
            </div>
          ) : (
            <ul className="mt-6 grid gap-x-6 gap-y-6 xl:grid-cols-2">
              {visible.map((g) => {
                const status = normalizeStatus(g.status);
                const p = priorityOf(g);
                const isBusy = (label: string) => busy === g.id + label;
                const disabled = !canWrite || busy !== null;
                return (
                  // Each card spans two rows of the list's grid and shares them (subgrid), so the details
                  // and the note areas line up across neighbouring cards whatever their content length.
                  <li key={g.id} className="row-span-2 grid grid-rows-subgrid gap-y-0 overflow-hidden rounded-md border border-line bg-surface">
                    <div className="grid sm:grid-cols-[220px_minmax(0,1fr)]">
                      <Thumb src={g.image_url} category={g.category} alt={`Photo: ${g.title}`} className="h-52 w-full sm:h-full sm:min-h-[260px]" />
                      <div className="flex min-w-0 flex-col gap-2.5 p-5">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                          <StatusChip status={g.status} />
                          <span className="text-[13.5px] text-muted">Reported {timeAgo(g.created_at, now)}</span>
                        </div>
                        <h2 className="font-display text-xl font-bold leading-snug">{g.title}</h2>
                        <p className="text-[14.5px]"><span className="text-muted">Department: </span><span className="font-semibold">{g.responsible_department}</span></p>
                        <p className="text-[14px] text-muted">{g.address_display}</p>
                        <p className="text-[14px]">
                          <span className="font-semibold" style={{ color: PRIORITY_META[p].color }}>{PRIORITY_META[p].label} priority</span>
                          <span className="text-muted"> · urgency {g.urgency_score} · {g.category}</span>
                        </p>
                        <div className="mt-auto pt-2"><SlaClock record={g} now={now} /></div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 border-t border-line p-5">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <label htmlFor={`n-${g.id}`} className="text-[15px] font-semibold">Public note</label>
                        <span className="text-[13px] text-muted">Shown to everyone on the ledger and the report page</span>
                      </div>
                      <textarea
                        id={`n-${g.id}`}
                        rows={3}
                        maxLength={500}
                        className={`${input} resize-y`}
                        placeholder="For example: Repair crew assigned, work expected to finish by Friday."
                        value={noteFor(g)}
                        onChange={(e) => setNotes((n) => ({ ...n, [g.id]: e.target.value }))}
                      />
                      <div className="mt-auto flex flex-wrap items-center gap-2.5">
                        {status === 'OPEN' && (
                          <button type="button" disabled={disabled} onClick={() => update(g, 'IN_PROGRESS', 'review')} className="flex items-center gap-2 rounded border border-sign px-4 py-2.5 text-[15px] font-semibold text-sign hover:bg-raised disabled:opacity-50">
                            {isBusy('review') && <LoaderCircle className="h-4 w-4 animate-spin" />} Mark under review
                          </button>
                        )}
                        {status !== 'RESOLVED' && (
                          <button type="button" disabled={disabled} onClick={() => update(g, 'RESOLVED', 'resolve')} className="flex items-center gap-2 rounded bg-ok px-4 py-2.5 text-[15px] font-semibold text-white hover:brightness-110 disabled:opacity-50">
                            {isBusy('resolve') && <LoaderCircle className="h-4 w-4 animate-spin" />} Mark resolved
                          </button>
                        )}
                        <button type="button" disabled={disabled} onClick={() => update(g, status, 'save')} className="flex items-center gap-2 rounded border border-line px-4 py-2.5 text-[15px] font-semibold hover:bg-raised disabled:opacity-50">
                          {isBusy('save') && <LoaderCircle className="h-4 w-4 animate-spin" />} Save note
                        </button>
                        {status === 'RESOLVED' && (
                          <button type="button" disabled={disabled} onClick={() => update(g, 'OPEN', 'reopen')} className="flex items-center gap-2 rounded px-3 py-2.5 text-[15px] font-semibold text-muted hover:bg-raised hover:text-ink disabled:opacity-50">
                            {isBusy('reopen') && <LoaderCircle className="h-4 w-4 animate-spin" />} Reopen
                          </button>
                        )}
                        <a href={`/?report=${g.id}`} target="_blank" rel="noreferrer" className="ml-auto flex items-center gap-1 text-[14px] font-semibold text-sign hover:underline">
                          View public page <ArrowUpRight className="h-4 w-4" />
                        </a>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </main>
      )}

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 left-1/2 z-50 w-[min(92vw,520px)] -translate-x-1/2 rounded border px-4 py-3 text-[14.5px] shadow-lg ${
            toast.ok ? 'border-ink bg-ink text-paper' : 'border-warn bg-surface text-ink'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
