'use client';

import { useMemo, useState } from 'react';
import { Download, Search, ThumbsUp } from 'lucide-react';
import type { GrievanceRecord } from '@/types/grievance';
import { applyFilters, DEFAULT_FILTERS, type Filters, type SortKey } from '@/lib/filters';
import { csvEscape, normalizeStatus, PRIORITY_META, priorityOf, STATUS_META, timeAgo, type Status } from '@/lib/format';
import SlaClock from '@/components/SlaClock';
import Thumb from '@/components/Thumb';

interface Props {
  reports: GrievanceRecord[];
  visible: GrievanceRecord[];
  filters: Filters;
  onFilters: (f: Filters) => void;
  now: number;
  mineIds: string[];
  votedIds: string[];
  supportingId: string | null;
  selectedId: string | null;
  onOpen: (id: string) => void;
  onSupport: (id: string) => void;
}

const STATUS_STYLE: Record<Status, string> = {
  OPEN: 'border-line text-ink',
  IN_PROGRESS: 'border-sign text-sign',
  RESOLVED: 'border-ok text-ok',
};

export function StatusChip({ status }: { status?: string }) {
  const s = normalizeStatus(status);
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-[3px] border px-2 py-0.5 text-[13px] font-semibold ${STATUS_STYLE[s]}`}>
      {STATUS_META[s].label}
    </span>
  );
}

function exportCsv(rows: GrievanceRecord[]) {
  const head = ['id', 'created_at', 'title', 'category', 'department', 'priority', 'urgency_score', 'sla_hours', 'status', 'resolved_at', 'department_note', 'supporters', 'latitude', 'longitude', 'address'];
  const lines = rows.map((g) =>
    [g.id, g.created_at, g.title, g.category, g.responsible_department, g.priority_level, g.urgency_score, g.statutory_sla_hours, normalizeStatus(g.status), g.resolved_at ?? '', g.resolution_note ?? '', g.upvotes, g.latitude, g.longitude, g.address_display]
      .map(csvEscape)
      .join(',')
  );
  const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `civicpulse-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const select =
  'w-full min-w-0 rounded border border-line bg-surface px-3 py-2.5 text-[14px] text-ink focus:border-sign focus:outline-none sm:w-auto sm:py-2';

export default function Ledger({ reports, visible, filters, onFilters, now, mineIds, votedIds, supportingId, selectedId, onOpen, onSupport }: Props) {
  const [limit, setLimit] = useState(10);
  const set = (patch: Partial<Filters>) => {
    setLimit(10);
    onFilters({ ...filters, ...patch });
  };
  const categories = useMemo(() => Array.from(new Set(reports.map((r) => r.category).filter(Boolean))).sort(), [reports]);
  const shown = visible.slice(0, limit);
  const active = JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h2 className="font-display text-3xl font-extrabold sm:text-4xl">The public ledger</h2>
          <p className="mt-1.5 max-w-[60ch] text-[15px] text-muted">
            Every report, its responsible department and its deadline. Anyone can read it, and anyone can download it.
          </p>
        </div>
        <button
          type="button"
          onClick={() => exportCsv(visible)}
          disabled={visible.length === 0}
          className="flex items-center gap-2 rounded border border-line bg-surface px-3.5 py-2 text-[14px] font-semibold hover:bg-raised disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> Download CSV
        </button>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-2.5 rounded-md border border-line bg-surface p-3 sm:flex sm:flex-wrap sm:items-center">
        <div className="relative col-span-2 sm:col-span-1 sm:min-w-[200px] sm:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <label htmlFor="q" className="sr-only">Search reports</label>
          <input
            id="q"
            type="search"
            value={filters.q}
            onChange={(e) => set({ q: e.target.value })}
            placeholder="Search by title, place or department"
            className="w-full rounded border border-line bg-surface py-2 pl-9 pr-3 text-[14px] placeholder:text-muted focus:border-sign focus:outline-none"
          />
        </div>

        <label className="sr-only" htmlFor="f-status">Status</label>
        <select id="f-status" className={select} value={filters.status} onChange={(e) => set({ status: e.target.value as Filters['status'] })}>
          <option value="ALL">Any status</option>
          <option value="OPEN">Reported</option>
          <option value="IN_PROGRESS">Under review</option>
          <option value="RESOLVED">Resolved</option>
        </select>

        <label className="sr-only" htmlFor="f-priority">Priority</label>
        <select id="f-priority" className={select} value={filters.priority} onChange={(e) => set({ priority: e.target.value as Filters['priority'] })}>
          <option value="ALL">Any priority</option>
          {(Object.keys(PRIORITY_META) as (keyof typeof PRIORITY_META)[]).map((p) => (
            <option key={p} value={p}>{PRIORITY_META[p].label}</option>
          ))}
        </select>

        <label className="sr-only" htmlFor="f-cat">Category</label>
        <select id="f-cat" className={select} value={filters.category} onChange={(e) => set({ category: e.target.value })}>
          <option value="ALL">Any category</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <label className="sr-only" htmlFor="f-sort">Sort by</label>
        <select id="f-sort" className={select} value={filters.sort} onChange={(e) => set({ sort: e.target.value as SortKey })}>
          <option value="urgent">Most urgent first</option>
          <option value="overdue">Closest to deadline</option>
          <option value="supported">Most supported</option>
          <option value="newest">Newest first</option>
        </select>

        <label className="col-span-2 flex cursor-pointer items-center gap-2 rounded border border-line px-3 py-2.5 text-[14px] sm:col-span-1 sm:py-2 has-[:checked]:border-sign has-[:checked]:bg-raised">
          <input type="checkbox" checked={filters.mine} onChange={(e) => set({ mine: e.target.checked })} className="accent-[var(--sign)]" />
          My reports on this device
        </label>
      </div>

      <p className="mt-4 text-[14px] text-muted" aria-live="polite">
        Showing {Math.min(shown.length, visible.length)} of {visible.length} reports
        {active && (
          <>
            {' '}
            <button type="button" onClick={() => { setLimit(10); onFilters(DEFAULT_FILTERS); }} className="font-semibold text-sign underline underline-offset-2">
              Clear filters
            </button>
          </>
        )}
      </p>

      {visible.length === 0 ? (
        <div className="mt-3 rounded-md border border-dashed border-line px-6 py-14 text-center">
          <p className="font-display text-xl font-bold">No reports match these filters</p>
          <p className="mt-1 text-[15px] text-muted">Widen the filters, or be the first to report this kind of issue.</p>
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-md border border-line bg-surface">
          {shown.map((g) => {
            const p = priorityOf(g);
            const supported = votedIds.includes(g.id) || mineIds.includes(g.id);
            return (
              <li
                key={g.id}
                className={`relative grid grid-cols-[84px_minmax(0,1fr)] gap-x-4 gap-y-3 border-l-4 p-3.5 sm:gap-x-5 sm:p-4 sm:grid-cols-[96px_minmax(0,1fr)_230px] lg:grid-cols-[96px_minmax(0,1fr)_240px_268px] lg:items-center ${
                  g.id === selectedId ? 'bg-raised' : 'hover:bg-raised/60'
                }`}
                style={{ borderLeftColor: normalizeStatus(g.status) === 'RESOLVED' ? 'var(--ok)' : PRIORITY_META[p].color }}
              >
                <Thumb src={g.image_url} category={g.category} alt={`Photo: ${g.title}`} className="h-[64px] w-[84px] rounded-[3px] sm:h-[72px] sm:w-24" />

                <div className="min-w-0">
                  <h3 className="font-display text-[17px] font-bold leading-snug sm:text-[19px]">
                    <button type="button" onClick={() => onOpen(g.id)} className="text-left after:absolute after:inset-0 after:content-[''] hover:underline">
                      {g.title}
                    </button>
                  </h3>
                  <p className="mt-0.5 line-clamp-2 text-[14px] text-muted sm:truncate">{g.responsible_department}</p>
                  <p className="line-clamp-2 text-[13px] text-muted sm:truncate">
                    {g.address_display} · {timeAgo(g.created_at, now)}
                  </p>
                </div>

                <div className="col-span-2 sm:col-span-1 sm:col-start-2 lg:col-start-auto">
                  <SlaClock record={g} now={now} />
                </div>

                <div className="relative z-10 col-span-2 flex items-center gap-3 sm:col-span-1 sm:col-start-3 sm:row-start-1 sm:row-span-2 sm:flex-col sm:items-stretch lg:col-start-auto lg:row-auto lg:row-span-1 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-center gap-2">
                    <StatusChip status={g.status} />
                    <span className="whitespace-nowrap text-[13px] font-semibold" style={{ color: PRIORITY_META[p].color }}>
                      {PRIORITY_META[p].label} · {g.urgency_score}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSupport(g.id)}
                    disabled={supportingId === g.id || supported}
                    aria-label={supported ? `You support this report. ${g.upvotes} supporters.` : `Support this report. ${g.upvotes} supporters.`}
                    className={`ml-auto flex min-w-[64px] items-center justify-center gap-1.5 rounded border px-3 py-1.5 text-[14px] font-semibold sm:ml-0 ${
                      supported ? 'border-sign bg-sign text-on-sign' : 'border-line bg-surface hover:border-sign'
                    } disabled:cursor-default`}
                  >
                    <ThumbsUp className="h-4 w-4" />
                    <span className="tnum">{g.upvotes}</span>
                  </button>
                </div>

                {g.resolution_note && (
                  <p
                    className={`relative z-10 col-span-full rounded-[3px] border-l-4 bg-raised px-3.5 py-2.5 text-[14px] ${
                      normalizeStatus(g.status) === 'RESOLVED' ? 'border-ok' : 'border-sign'
                    }`}
                  >
                    <span className="font-semibold">Department note: </span>
                    {g.resolution_note}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {visible.length > limit && (
        <div className="mt-5 text-center">
          <button type="button" onClick={() => setLimit((l) => l + 10)} className="rounded border border-line bg-surface px-5 py-2.5 text-[15px] font-semibold hover:bg-raised">
            Show 10 more
          </button>
        </div>
      )}
    </div>
  );
}

export { applyFilters };
