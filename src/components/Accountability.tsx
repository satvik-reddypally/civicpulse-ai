'use client';

import { useMemo } from 'react';
import type { GrievanceRecord } from '@/types/grievance';
import { getSla, normalizeStatus } from '@/lib/format';
import { SLA_CHARTER } from '@/lib/sla-charter';

interface DeptRow {
  dept: string;
  total: number;
  resolved: number;
  overdue: number;
  onTime: number;
  timed: number;
}

export default function Accountability({ reports, now }: { reports: GrievanceRecord[]; now: number }) {
  const { rows, categories } = useMemo(() => {
    const map = new Map<string, DeptRow>();
    const cats = new Map<string, number>();
    for (const g of reports) {
      const key = g.responsible_department || 'Unassigned';
      const row = map.get(key) ?? { dept: key, total: 0, resolved: 0, overdue: 0, onTime: 0, timed: 0 };
      row.total += 1;
      const sla = getSla(g, now);
      if (normalizeStatus(g.status) === 'RESOLVED') {
        row.resolved += 1;
        if (sla.state === 'resolved_on_time') { row.onTime += 1; row.timed += 1; }
        if (sla.state === 'resolved_late') row.timed += 1;
      } else if (sla.state === 'overdue') {
        row.overdue += 1;
      }
      map.set(key, row);
      cats.set(g.category, (cats.get(g.category) ?? 0) + 1);
    }
    return {
      rows: [...map.values()].sort((a, b) => b.overdue - a.overdue || b.total - a.total),
      categories: [...cats.entries()].sort((a, b) => b[1] - a[1]),
    };
  }, [reports, now]);

  const maxCat = Math.max(1, ...categories.map(([, n]) => n));
  const th = 'px-4 py-2.5 text-left text-[13px] font-semibold text-muted';
  const td = 'px-4 py-3 text-[14.5px] tnum';

  return (
    <div>
      <h2 className="font-display text-3xl font-extrabold sm:text-4xl">Who is keeping their deadlines</h2>
      <p className="mt-1.5 max-w-[62ch] text-[15px] text-muted">
        Calculated live from the ledger. A department is only credited when a report is marked resolved, and only counted on time if that happens before the deadline.
      </p>

      <div className="mt-6 grid gap-8 lg:grid-cols-12">
        <div className="overflow-x-auto rounded-md border border-line bg-surface lg:col-span-8">
          <table className="w-full min-w-[560px] border-collapse">
            <caption className="sr-only">Reports, resolutions and overdue counts by department</caption>
            <thead className="border-b border-line bg-raised">
              <tr>
                <th scope="col" className={th}>Department</th>
                <th scope="col" className={`${th} text-right`}>Reports</th>
                <th scope="col" className={`${th} text-right`}>Resolved</th>
                <th scope="col" className={`${th} text-right`}>Overdue now</th>
                <th scope="col" className={`${th} text-right`}>Resolved on time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-muted">No reports yet.</td></tr>
              )}
              {rows.map((r) => (
                <tr key={r.dept}>
                  <th scope="row" className="px-4 py-3 text-left text-[14.5px] font-semibold">{r.dept}</th>
                  <td className={`${td} text-right`}>{r.total}</td>
                  <td className={`${td} text-right`}>{r.resolved}</td>
                  <td className={`${td} text-right font-semibold ${r.overdue ? 'text-danger' : 'text-muted'}`}>{r.overdue}</td>
                  <td className={`${td} text-right`}>{r.timed ? `${Math.round((r.onTime / r.timed) * 100)}%` : 'No data yet'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-4">
          <h3 className="font-display text-xl font-bold">What people report</h3>
          <ul className="mt-3 space-y-3">
            {categories.length === 0 && <li className="text-[14px] text-muted">No reports yet.</li>}
            {categories.map(([name, n]) => (
              <li key={name}>
                <div className="flex justify-between text-[14px]"><span>{name}</span><span className="font-semibold tnum">{n}</span></div>
                <div className="mt-1 h-2 rounded-[2px] bg-line"><div className="h-full rounded-[2px] bg-sign" style={{ width: `${(n / maxCat) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-10">
        <h3 className="font-display text-xl font-bold">The deadlines behind the clock</h3>
        <p className="mt-1 max-w-[66ch] text-[14.5px] text-muted">
          The AI agent decides which row applies to a photo. The department and deadline then come from this table, never from the model. Higher severity gets the shorter deadline. These are reference targets, not legal limits, and can be edited in <code className="rounded bg-raised px-1.5 py-0.5 text-[13px]">src/lib/sla-charter.ts</code>.
        </p>
        <div className="mt-4 overflow-x-auto rounded-md border border-line bg-surface">
          <table className="w-full min-w-[640px] border-collapse">
            <caption className="sr-only">Reference service-level targets by issue type</caption>
            <thead className="border-b border-line bg-raised">
              <tr>
                <th scope="col" className={th}>Issue type</th>
                <th scope="col" className={th}>Examples</th>
                <th scope="col" className={th}>Department</th>
                <th scope="col" className={`${th} text-right`}>Target</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {SLA_CHARTER.map((c) => (
                <tr key={c.id}>
                  <th scope="row" className="px-4 py-3 text-left text-[14.5px] font-semibold">{c.label}</th>
                  <td className="px-4 py-3 text-[14px] text-muted">{c.examples}</td>
                  <td className="px-4 py-3 text-[14px]">{c.department}</td>
                  <td className={`${td} text-right`}>{c.slaMinHours === c.slaMaxHours ? `${c.slaMinHours} h` : `${c.slaMinHours} to ${c.slaMaxHours} h`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
