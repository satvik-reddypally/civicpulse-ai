import type { GrievanceRecord } from '@/types/grievance';
import { getSla, normalizeStatus, priorityOf, type Priority, type Status } from '@/lib/format';

export type SortKey = 'urgent' | 'newest' | 'supported' | 'overdue';

export interface Filters {
  q: string;
  status: 'ALL' | Status;
  priority: 'ALL' | Priority;
  category: string;
  mine: boolean;
  sort: SortKey;
}

export const DEFAULT_FILTERS: Filters = { q: '', status: 'ALL', priority: 'ALL', category: 'ALL', mine: false, sort: 'urgent' };

export function applyFilters(reports: GrievanceRecord[], f: Filters, mineIds: string[], now: number): GrievanceRecord[] {
  const q = f.q.trim().toLowerCase();
  const filtered = reports.filter((g) => {
    if (f.status !== 'ALL' && normalizeStatus(g.status) !== f.status) return false;
    if (f.priority !== 'ALL' && priorityOf(g) !== f.priority) return false;
    if (f.category !== 'ALL' && g.category !== f.category) return false;
    if (f.mine && !mineIds.includes(g.id)) return false;
    if (q) {
      const hay = `${g.title} ${g.category} ${g.responsible_department} ${g.address_display}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const open = (g: GrievanceRecord) => normalizeStatus(g.status) !== 'RESOLVED';
  const byCreated = (a: GrievanceRecord, b: GrievanceRecord) => Date.parse(b.created_at) - Date.parse(a.created_at);

  return [...filtered].sort((a, b) => {
    switch (f.sort) {
      case 'newest':
        return byCreated(a, b);
      case 'supported':
        return (b.upvotes || 0) - (a.upvotes || 0) || byCreated(a, b);
      case 'overdue': {
        const ra = open(a) ? getSla(a, now).remainingMs : Infinity;
        const rb = open(b) ? getSla(b, now).remainingMs : Infinity;
        return ra - rb || byCreated(a, b);
      }
      default:
        return Number(open(b)) - Number(open(a)) || (b.urgency_score || 0) - (a.urgency_score || 0) || byCreated(a, b);
    }
  });
}
