import type { GrievanceRecord } from '@/types/grievance';

export type Status = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
export type Priority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export const STATUS_META: Record<Status, { label: string; hint: string }> = {
  OPEN: { label: 'Reported', hint: 'Waiting for the department to pick it up' },
  IN_PROGRESS: { label: 'Under review', hint: 'The department has acknowledged it' },
  RESOLVED: { label: 'Resolved', hint: 'Marked as fixed' },
};

export function normalizeStatus(s?: string | null): Status {
  const v = (s || 'OPEN').toUpperCase().replace(/\s+/g, '_');
  if (v === 'RESOLVED' || v === 'CLOSED') return 'RESOLVED';
  if (v === 'IN_PROGRESS' || v === 'ACKNOWLEDGED') return 'IN_PROGRESS';
  return 'OPEN';
}

export const PRIORITY_META: Record<Priority, { label: string; color: string }> = {
  CRITICAL: { label: 'Critical', color: '#c62f2f' },
  HIGH: { label: 'High', color: '#d9650f' },
  MEDIUM: { label: 'Medium', color: '#b78a00' },
  LOW: { label: 'Low', color: '#3b7a8a' },
};

export function priorityOf(g: Pick<GrievanceRecord, 'priority_level'>): Priority {
  const p = String(g.priority_level || 'LOW').toUpperCase();
  return (p in PRIORITY_META ? p : 'LOW') as Priority;
}

export type SlaState = 'on_track' | 'due_soon' | 'overdue' | 'resolved_on_time' | 'resolved_late' | 'resolved';

export interface SlaInfo {
  state: SlaState;
  dueAt: number;
  totalMs: number;
  remainingMs: number;
  /** Share of the allowed time already used, 0 to 100. */
  elapsedPct: number;
  label: string;
}

export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.floor(Math.abs(ms) / 60000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) {
    const rest = minutes % 60;
    return rest ? `${hours}h ${rest}m` : `${hours}h`;
  }
  const days = Math.floor(hours / 24);
  const restH = hours % 24;
  return restH ? `${days}d ${restH}h` : `${days}d`;
}

export function getSla(g: GrievanceRecord, now: number = Date.now()): SlaInfo {
  const start = Date.parse(g.created_at);
  const totalMs = Math.max(1, Number(g.statutory_sla_hours) || 48) * 3600 * 1000;
  const dueAt = start + totalMs;
  const remainingMs = dueAt - now;
  const status = normalizeStatus(g.status);

  if (status === 'RESOLVED') {
    const resolvedAt = g.resolved_at ? Date.parse(g.resolved_at) : NaN;
    if (!isNaN(resolvedAt)) {
      const late = resolvedAt > dueAt;
      return {
        state: late ? 'resolved_late' : 'resolved_on_time',
        dueAt,
        totalMs,
        remainingMs,
        elapsedPct: Math.min(100, ((resolvedAt - start) / totalMs) * 100),
        label: late ? 'Resolved after the deadline' : 'Resolved within the deadline',
      };
    }
    return { state: 'resolved', dueAt, totalMs, remainingMs, elapsedPct: 100, label: 'Resolved' };
  }

  const elapsedPct = Math.max(0, Math.min(100, ((now - start) / totalMs) * 100));
  if (remainingMs < 0) {
    return { state: 'overdue', dueAt, totalMs, remainingMs, elapsedPct: 100, label: `Overdue by ${formatDuration(remainingMs)}` };
  }
  const state: SlaState = remainingMs < totalMs * 0.25 ? 'due_soon' : 'on_track';
  return { state, dueAt, totalMs, remainingMs, elapsedPct, label: `Due in ${formatDuration(remainingMs)}` };
}

export function timeAgo(iso: string, now: number = Date.now()): string {
  const diff = now - Date.parse(iso);
  if (isNaN(diff)) return '';
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function isPollution(g: Pick<GrievanceRecord, 'category' | 'responsible_department'>): boolean {
  return /pollution|environment/i.test(`${g.category} ${g.responsible_department}`);
}

export function csvEscape(v: unknown): string {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
