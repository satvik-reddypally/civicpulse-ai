'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Crosshair } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import type { GrievanceRecord } from '@/types/grievance';
import { applyFilters, DEFAULT_FILTERS, type Filters } from '@/lib/filters';
import { getSla, normalizeStatus, PRIORITY_META } from '@/lib/format';
import { buildDemoReports, isDemoId } from '@/lib/demo-data';
import { addMyReportId, addVotedId, getDeviceId, getMyReportIds, getVotedIds } from '@/lib/device';
import { useNow } from '@/lib/useNow';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import ReportPanel, { type SubmitResult } from '@/components/ReportPanel';
import Ledger from '@/components/Ledger';
import ReportDrawer from '@/components/ReportDrawer';
import Accountability from '@/components/Accountability';
import type { MapFocus } from '@/components/LiveMap';

const LiveMap = dynamic(() => import('@/components/LiveMap'), {
  ssr: false,
  loading: () => <div className="flex h-full min-h-[420px] items-center justify-center bg-raised text-[15px] text-muted">Loading map…</div>,
});

const CITIES = [
  { name: 'Ahmedabad', lat: 23.0225, lon: 72.5714 },
  { name: 'Hyderabad', lat: 17.385, lon: 78.4867 },
  { name: 'Bengaluru', lat: 12.9716, lon: 77.5946 },
  { name: 'Mumbai', lat: 19.076, lon: 72.8777 },
  { name: 'New Delhi', lat: 28.6139, lon: 77.209 },
];

export default function Home() {
  const now = useNow(30000);
  const [dark, setDark] = useState(false);
  const [live, setLive] = useState<GrievanceRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [pin, setPin] = useState({ lat: CITIES[0].lat, lon: CITIES[0].lon });
  const [focus, setFocus] = useState<MapFocus>({ lat: CITIES[0].lat, lon: CITIES[0].lon, nonce: 0 });
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mineIds, setMineIds] = useState<string[]>([]);
  const [votedIds, setVotedIds] = useState<string[]>([]);
  const [supportingId, setSupportingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const initialReport = useRef<string | null>(null);

  const demo = useMemo(() => buildDemoReports(), []);
  const isDemo = loaded && live.length === 0;
  const reports = isDemo ? demo : live;

  const say = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  // Theme
  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'));
  }, []);
  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('cp_theme', next ? 'dark' : 'light');
    } catch {
      /* storage unavailable */
    }
  };

  // Device-local state and deep link
  useEffect(() => {
    getDeviceId();
    setMineIds(getMyReportIds());
    setVotedIds(getVotedIds());
    initialReport.current = new URLSearchParams(window.location.search).get('report');
  }, []);

  const fetchReports = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoaded(true);
      return;
    }
    const { data, error } = await supabase.from('grievances').select('*').order('created_at', { ascending: false }).limit(500);
    if (!error && data) setLive(data as GrievanceRecord[]);
    setLoaded(true);
  }, []);

  useEffect(() => {
    fetchReports();
    if (!isSupabaseConfigured) return;
    let timer: number | undefined;
    const channel = supabase
      .channel('ledger')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'grievances' }, () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(fetchReports, 400);
      })
      .subscribe();
    return () => {
      window.clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [fetchReports]);

  // Open a shared link once the data has arrived.
  useEffect(() => {
    if (!loaded || !initialReport.current) return;
    const found = reports.find((r) => r.id === initialReport.current);
    initialReport.current = null;
    if (found) setSelectedId(found.id);
  }, [loaded, reports]);

  const open = useCallback((id: string) => {
    setSelectedId(id);
    window.history.replaceState(null, '', `?report=${id}`);
  }, []);
  const close = useCallback(() => {
    setSelectedId(null);
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const selected = reports.find((r) => r.id === selectedId) ?? null;

  const moveTo = (lat: number, lon: number, zoom?: number) => setFocus((f) => ({ lat, lon, zoom, nonce: f.nonce + 1 }));

  const onLocate = (lat: number, lon: number) => {
    setPin({ lat, lon });
    moveTo(lat, lon, 16);
  };

  const onResult = ({ record, duplicate, counted }: SubmitResult) => {
    if (duplicate) {
      addVotedId(record.id);
      setVotedIds(getVotedIds());
      say(counted === false ? 'This is already reported nearby, and you already support it.' : 'This problem is already on the ledger. Your support was added to it.');
    } else {
      addMyReportId(record.id);
      setMineIds(getMyReportIds());
      say('Report sent. The deadline clock is running.');
    }
    setLive((prev) => [record, ...prev.filter((r) => r.id !== record.id)]);
    moveTo(record.latitude, record.longitude, 16);
    open(record.id);
    fetchReports();
  };

  const onSupport = async (id: string) => {
    if (isDemoId(id)) {
      say('This is a sample report. Send a real one to try supporting.');
      return;
    }
    if (votedIds.includes(id) || mineIds.includes(id)) return;
    setSupportingId(id);
    try {
      const res = await fetch('/api/upvote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-device-id': getDeviceId() },
        body: JSON.stringify({ id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not add your support.');
      addVotedId(id);
      setVotedIds(getVotedIds());
      if (json.grievance) setLive((prev) => prev.map((r) => (r.id === id ? { ...r, ...json.grievance } : r)));
      say(json.counted === false ? 'You already support this report.' : 'Thanks. Your support was added.');
    } catch (e) {
      say(e instanceof Error ? e.message : 'Could not add your support.');
    } finally {
      setSupportingId(null);
    }
  };

  const visible = useMemo(() => applyFilters(reports, filters, mineIds, now), [reports, filters, mineIds, now]);

  const stats = useMemo(() => {
    let openN = 0;
    let overdue = 0;
    let resolved = 0;
    let onTime = 0;
    let timed = 0;
    for (const g of reports) {
      const s = getSla(g, now);
      if (normalizeStatus(g.status) === 'RESOLVED') {
        resolved += 1;
        if (s.state === 'resolved_on_time') { onTime += 1; timed += 1; }
        if (s.state === 'resolved_late') timed += 1;
      } else {
        openN += 1;
        if (s.state === 'overdue') overdue += 1;
      }
    }
    return { openN, overdue, resolved, onTimePct: timed ? Math.round((onTime / timed) * 100) : null };
  }, [reports, now]);

  return (
    <div id="top">
      <SiteHeader dark={dark} onToggleTheme={toggleTheme} />

      {isDemo && (
        <div className="border-b border-line bg-caution/25">
          <p className="mx-auto max-w-[1320px] px-5 py-2.5 text-[14px] sm:px-8">
            <strong>Sample data.</strong>{' '}
            {isSupabaseConfigured
              ? 'The ledger is empty, so these invented reports show how the product looks. Send the first real report below and they disappear.'
              : 'The database is not connected, so these invented reports show how the product looks.'}
          </p>
        </div>
      )}

      <main>
        <section className="border-b border-line">
          <div className="mx-auto grid max-w-[1320px] items-end gap-10 px-5 py-12 sm:px-8 lg:grid-cols-12 lg:py-16">
            <div className="lg:col-span-7">
              <h1 className="font-display text-[clamp(2.5rem,5.6vw,4.6rem)] font-extrabold leading-[0.98]">
                Every report starts a public clock.
              </h1>
              <p className="mt-6 max-w-[54ch] text-lg text-muted">
                Photograph a broken road, a leaking pipe or a pile of garbage. CivicPulse AI identifies the problem, names the department responsible, sets a deadline and keeps the outcome on the public record.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#report" className="rounded bg-caution px-6 py-3 text-base font-bold text-on-caution hover:brightness-95">Report an issue</a>
                <a href="#ledger" className="rounded border border-ink/70 px-6 py-3 text-base font-semibold hover:bg-raised">Read the public ledger</a>
              </div>
            </div>

            <aside className="lg:col-span-5" aria-label="Live ledger totals">
              <div className="rounded-md bg-sign-deep p-1.5 text-white shadow-sm">
                <div className="rounded-[5px] border-2 border-white/90 px-5 py-5">
                  <p className="text-[14px] text-white/80">{isDemo ? 'Sample ledger' : 'Live from the ledger'}</p>
                  <dl className="mt-3 grid grid-cols-3 divide-x divide-white/25">
                    <div className="pr-3">
                      <dt className="text-[14px] text-white/85">Open</dt>
                      <dd className="font-display text-[clamp(2.4rem,4.4vw,3.4rem)] font-extrabold leading-none tnum">{stats.openN}</dd>
                    </div>
                    <div className="px-3">
                      <dt className="text-[14px] text-white/85">Past deadline</dt>
                      <dd className="font-display text-[clamp(2.4rem,4.4vw,3.4rem)] font-extrabold leading-none tnum text-caution">{stats.overdue}</dd>
                    </div>
                    <div className="pl-3">
                      <dt className="text-[14px] text-white/85">Resolved</dt>
                      <dd className="font-display text-[clamp(2.4rem,4.4vw,3.4rem)] font-extrabold leading-none tnum">{stats.resolved}</dd>
                    </div>
                  </dl>
                  <p className="mt-5 border-t border-white/25 pt-3 text-[14px] text-white/90">
                    {stats.onTimePct === null
                      ? 'No report has been resolved yet, so there is no on-time rate.'
                      : `${stats.onTimePct}% of resolved reports were fixed before their deadline.`}
                  </p>
                </div>
              </div>
            </aside>
          </div>
        </section>

        <section id="report" className="mx-auto max-w-[1320px] px-5 pt-14 sm:px-8">
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <ReportPanel lat={pin.lat} lon={pin.lon} onLocate={onLocate} onResult={onResult} />
            </div>

            <div className="flex flex-col lg:col-span-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Jump to a city">
                  {CITIES.map((c) => (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => { setPin({ lat: c.lat, lon: c.lon }); moveTo(c.lat, c.lon, 12); }}
                      className="rounded-full border border-line bg-surface px-3 py-1 text-[13.5px] font-medium hover:border-sign"
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
                <p className="flex items-center gap-1.5 text-[13px] text-muted">
                  <Crosshair className="h-4 w-4" /> Tap the map to place your pin
                </p>
              </div>

              <div className="relative min-h-[420px] flex-1 overflow-hidden rounded-md border border-line">
                <LiveMap
                  reports={visible}
                  pin={pin}
                  focus={focus}
                  selectedId={selectedId}
                  dark={dark}
                  now={now}
                  onPick={(lat, lon) => setPin({ lat, lon })}
                  onSelect={open}
                />
              </div>

              <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-muted" aria-label="Map legend">
                {(Object.keys(PRIORITY_META) as (keyof typeof PRIORITY_META)[]).map((k) => (
                  <li key={k} className="flex items-center gap-1.5">
                    <i className="h-3 w-3 rounded-full" style={{ background: PRIORITY_META[k].color }} /> {PRIORITY_META[k].label}
                  </li>
                ))}
                <li className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-full bg-ok/70" /> Resolved</li>
                <li className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-full border-2 border-dashed border-danger" /> Past deadline</li>
              </ul>
            </div>
          </div>
        </section>

        <section id="ledger" className="mx-auto max-w-[1320px] px-5 pt-24 sm:px-8">
          <Ledger
            reports={reports}
            visible={visible}
            filters={filters}
            onFilters={setFilters}
            now={now}
            mineIds={mineIds}
            votedIds={votedIds}
            supportingId={supportingId}
            selectedId={selectedId}
            onOpen={open}
            onSupport={onSupport}
          />
        </section>

        <section id="accountability" className="mx-auto max-w-[1320px] px-5 pt-24 sm:px-8">
          <Accountability reports={reports} now={now} />
        </section>
      </main>

      <SiteFooter />

      {selected && (
        <ReportDrawer
          record={selected}
          now={now}
          isDemo={isDemoId(selected.id)}
          supported={votedIds.includes(selected.id) || mineIds.includes(selected.id)}
          supporting={supportingId === selected.id}
          onClose={close}
          onSupport={() => onSupport(selected.id)}
        />
      )}

      {toast && (
        <div role="status" className="fixed bottom-5 left-1/2 z-[60] w-[min(92vw,460px)] -translate-x-1/2 rounded border border-ink bg-ink px-4 py-3 text-[14.5px] text-paper shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
