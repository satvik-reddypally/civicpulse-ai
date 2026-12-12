'use client';

import type { GrievanceRecord } from '@/types/grievance';
import { getSla, type SlaState } from '@/lib/format';

const FILL: Record<SlaState, string> = {
  on_track: 'bg-sign',
  due_soon: 'bg-warn',
  overdue: 'hazard',
  resolved_on_time: 'bg-ok',
  resolved_late: 'bg-warn',
  resolved: 'bg-ok',
};

const TEXT: Record<SlaState, string> = {
  on_track: 'text-ink',
  due_soon: 'text-warn',
  overdue: 'text-danger',
  resolved_on_time: 'text-ok',
  resolved_late: 'text-warn',
  resolved: 'text-ok',
};

/** The deadline clock: how much of the allowed time has been used, and what is left. */
export default function SlaClock({ record, now, large = false }: { record: GrievanceRecord; now: number; large?: boolean }) {
  const sla = getSla(record, now);
  const due = new Date(sla.dueAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  return (
    <div>
      <div className={`flex items-baseline justify-between gap-3 ${large ? 'text-base' : 'text-[13px]'}`}>
        <span className={`font-semibold tnum ${TEXT[sla.state]}`}>{sla.label}</span>
        <span className="text-muted tnum shrink-0">{record.statutory_sla_hours} h target</span>
      </div>
      <div
        className={`mt-1.5 overflow-hidden rounded-[2px] bg-line ${large ? 'h-3' : 'h-2'}`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(sla.elapsedPct)}
        aria-label={`${sla.label}. Deadline ${due}.`}
      >
        <div className={`h-full ${FILL[sla.state]}`} style={{ width: `${Math.max(3, sla.elapsedPct)}%` }} />
      </div>
      {large && <p className="mt-1.5 text-[13px] text-muted">Deadline: {due}</p>}
    </div>
  );
}
