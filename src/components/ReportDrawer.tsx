'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, FileDown, Link2, ThumbsUp, Volume2, VolumeX, X } from 'lucide-react';
import type { GrievanceRecord } from '@/types/grievance';
import { isPollution, normalizeStatus, PRIORITY_META, priorityOf, STATUS_META } from '@/lib/format';
import { languageTag } from '@/lib/languages';
import { StatusChip } from '@/components/Ledger';
import SlaClock from '@/components/SlaClock';
import Thumb from '@/components/Thumb';

interface Props {
  record: GrievanceRecord;
  now: number;
  supported: boolean;
  supporting: boolean;
  isDemo: boolean;
  onClose: () => void;
  onSupport: () => void;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line px-5 py-5 sm:px-6">
      <h3 className="mb-3 font-display text-lg font-bold">{title}</h3>
      {children}
    </section>
  );
}

function Stepper({ record }: { record: GrievanceRecord }) {
  const status = normalizeStatus(record.status);
  const reached = status === 'RESOLVED' ? 3 : status === 'IN_PROGRESS' ? 2 : 1;
  const fmt = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
  const steps = [
    { label: 'Reported', sub: fmt(record.created_at) },
    { label: 'Under review', sub: reached >= 2 ? STATUS_META.IN_PROGRESS.hint : 'Not yet acknowledged' },
    { label: 'Resolved', sub: reached >= 3 ? fmt(record.resolved_at) || 'Marked as fixed' : 'Pending' },
  ];
  return (
    <ol className="grid grid-cols-3 gap-2">
      {steps.map((s, i) => {
        const done = i < reached;
        return (
          <li key={s.label} className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-[12px] font-bold ${
                  done ? 'border-ok bg-ok text-white' : 'border-line text-muted'
                }`}
                aria-hidden="true"
              >
                {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
              </span>
              <span className={`h-0.5 flex-1 ${i < 2 ? (i + 1 < reached ? 'bg-ok' : 'bg-line') : 'bg-transparent'}`} aria-hidden="true" />
            </div>
            <p className={`mt-2 text-[14px] font-semibold ${done ? '' : 'text-muted'}`}>{s.label}</p>
            <p className="text-[12.5px] leading-snug text-muted">{s.sub}</p>
          </li>
        );
      })}
    </ol>
  );
}

export default function ReportDrawer({ record, now, supported, supporting, isDemo, onClose, onSupport }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState<'link' | 'notice' | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const ctx = record.live_weather_context;
  const p = priorityOf(record);
  const breakdown = ctx?.score_breakdown;

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      window.speechSynthesis?.cancel();
    };
  }, [onClose]);

  const flash = (k: 'link' | 'notice') => {
    setCopied(k);
    window.setTimeout(() => setCopied(null), 1800);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/?report=${record.id}`);
      flash('link');
    } catch {
      /* clipboard unavailable */
    }
  };
  const copyNotice = async () => {
    try {
      await navigator.clipboard.writeText(record.formal_legal_notice);
      flash('notice');
    } catch {
      /* clipboard unavailable */
    }
  };
  const downloadNotice = () => {
    const blob = new Blob([record.formal_legal_notice], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `civicpulse-complaint-${record.id.slice(0, 8)}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };
  const toggleSpeech = () => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(record.regional_citizen_explainer);
    u.lang = languageTag(record.citizen_language);
    u.rate = 0.95;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    synth.cancel();
    synth.speak(u);
    setSpeaking(true);
  };

  const places = ctx?.nearby_places?.length
    ? ctx.nearby_places.map((x) => `${x.name} (${x.type.replace(/_/g, ' ')}, ${x.distance_meters} m)`)
    : ctx?.nearby_critical_infrastructure ?? [];
  const w = ctx?.weather;
  const aq = ctx?.air_quality;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={record.title}>
      <button type="button" aria-label="Close report" tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-ink/50" />
      <div className="drawer-in relative flex h-dvh w-full max-w-[600px] flex-col overflow-y-auto bg-surface shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface/95 px-4 py-2.5 sm:px-6 sm:py-3 backdrop-blur">
          <StatusChip status={record.status} />
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={copyLink} className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-[14px] font-semibold text-sign hover:bg-raised">
              {copied === 'link' ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
              {copied === 'link' ? 'Link copied' : 'Copy link'}
            </button>
            <button ref={closeRef} type="button" onClick={onClose} aria-label="Close report" className="flex h-9 w-9 items-center justify-center rounded hover:bg-raised">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <Thumb src={record.image_url} category={record.category} alt={`Photo: ${record.title}`} className="h-44 w-full shrink-0 sm:h-64" />

        <div className="px-5 pb-5 pt-5 sm:px-6">
          <h2 className="font-display text-[24px] font-extrabold leading-tight sm:text-[28px]">{record.title}</h2>
          <p className="mt-1.5 text-[15px] text-muted">{record.address_display}</p>
          <p className="mt-3 text-[15px]">
            <span className="text-muted">Responsible department: </span>
            <span className="font-semibold">{record.responsible_department}</span>
          </p>
          <p className="mt-1 text-[14px]">
            <span className="font-semibold" style={{ color: PRIORITY_META[p].color }}>
              {PRIORITY_META[p].label} priority
            </span>
            <span className="text-muted"> · urgency {record.urgency_score} out of 100 · {record.category}</span>
          </p>
          {isDemo && <p className="mt-3 rounded border border-line bg-raised px-3 py-2 text-[13px] text-muted">This is a sample report, not a real incident.</p>}
        </div>

        <Section title="Deadline">
          <SlaClock record={record} now={now} large />
          <div className="mt-5">
            <Stepper record={record} />
          </div>
          {record.resolution_note && (
            <p className={`mt-4 rounded border-l-4 bg-raised px-4 py-3 text-[14.5px] ${normalizeStatus(record.status) === 'RESOLVED' ? 'border-ok' : 'border-sign'}`}>
              <span className="font-semibold">Note from the department: </span>
              {record.resolution_note}
            </p>
          )}
        </Section>

        <Section title="What the agent found">
          <p className="text-[15px]">{record.ai_summary}</p>
          {ctx?.severity_reasoning && (
            <p className="mt-2 text-[14px] text-muted">
              Severity {ctx.severity_score ?? '–'} out of 10: {ctx.severity_reasoning}
            </p>
          )}

          {breakdown && (
            <div className="mt-5">
              <p className="mb-2 text-[14px] font-semibold">Why it scored {breakdown.total} out of 100</p>
              <div className="flex h-3 overflow-hidden rounded-[2px] bg-line" role="img" aria-label={`Severity ${breakdown.severity_points}, nearby facilities ${breakdown.proximity_points}, weather ${breakdown.weather_points}`}>
                <div className="bg-sign" style={{ width: `${(breakdown.severity_points / 100) * 100}%` }} />
                <div className="bg-caution" style={{ width: `${breakdown.proximity_points}%` }} />
                <div className="bg-ink/60" style={{ width: `${breakdown.weather_points}%` }} />
              </div>
              <dl className="mt-2.5 grid grid-cols-3 gap-2 text-[13px]">
                <div><dt className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 bg-sign" />Visible severity</dt><dd className="font-semibold tnum">{breakdown.severity_points}</dd></div>
                <div><dt className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 bg-caution" />Facilities nearby</dt><dd className="font-semibold tnum">{breakdown.proximity_points}</dd></div>
                <div><dt className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 bg-ink/60" />Weather</dt><dd className="font-semibold tnum">{breakdown.weather_points}</dd></div>
              </dl>
            </div>
          )}
        </Section>

        <Section title="Measured context">
          <dl className="space-y-3 text-[14.5px]">
            <div>
              <dt className="font-semibold">Within 500 m</dt>
              <dd className="text-muted">{places.length ? places.join('; ') : 'No schools, hospitals or emergency facilities found.'}</dd>
            </div>
            {w && w.weather_condition !== 'Unavailable' && (
              <div>
                <dt className="font-semibold">Weather when reported</dt>
                <dd className="text-muted tnum">{w.weather_condition}, {w.temperature_c} °C, {w.precipitation_mm} mm precipitation</dd>
              </div>
            )}
            {aq && isPollution(record) && (
              <div>
                <dt className="font-semibold">Nearby air-quality reading</dt>
                <dd className="text-muted tnum">PM2.5 {String(aq.pm25)} ({aq.aqi_status}){aq.station_name ? `, ${aq.station_name}` : ''}</dd>
              </div>
            )}
          </dl>
        </Section>

        {record.regional_citizen_explainer && (
          <Section title={`In ${record.citizen_language}`}>
            <p className="text-[16px] leading-relaxed">{record.regional_citizen_explainer}</p>
            <button type="button" onClick={toggleSpeech} className="mt-3 flex items-center gap-2 rounded border border-line px-3.5 py-2 text-[14px] font-semibold hover:bg-raised">
              {speaking ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              {speaking ? 'Stop' : 'Listen'}
            </button>
          </Section>
        )}

        <Section title="Draft complaint letter">
          <p className="mb-3 text-[14px] text-muted">Written from the facts above. Review it, then send it to the department yourself.</p>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded border border-line bg-raised p-4 text-[13px] leading-relaxed">{record.formal_legal_notice}</pre>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={copyNotice} className="flex items-center gap-2 rounded border border-line px-3.5 py-2 text-[14px] font-semibold hover:bg-raised">
              {copied === 'notice' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied === 'notice' ? 'Copied' : 'Copy text'}
            </button>
            <button type="button" onClick={downloadNotice} className="flex items-center gap-2 rounded border border-line px-3.5 py-2 text-[14px] font-semibold hover:bg-raised">
              <FileDown className="h-4 w-4" /> Download .txt
            </button>
          </div>
        </Section>

        {record.agent_execution_trace?.length > 0 && (
          <section className="border-t border-line px-5 py-5 sm:px-6">
            <details>
              <summary className="cursor-pointer font-display text-lg font-bold">How this report was processed</summary>
              <ol className="mt-3 space-y-3">
                {record.agent_execution_trace.map((t) => (
                  <li key={t.step} className="text-[14px]">
                    <p className="font-semibold">{t.step}. {t.name} <span className="font-normal text-muted">via {t.source}</span></p>
                    <p className="text-muted">{t.detail}</p>
                  </li>
                ))}
              </ol>
            </details>
          </section>
        )}

        <div className="sticky bottom-0 mt-auto border-t border-line bg-surface/95 px-5 py-3 backdrop-blur sm:px-6 sm:py-4">
          <button
            type="button"
            onClick={onSupport}
            disabled={supporting || supported}
            className={`flex w-full items-center justify-center gap-2 rounded px-4 py-3 text-[15px] font-bold ${
              supported ? 'border border-sign text-sign' : 'bg-caution text-on-caution hover:brightness-95'
            } disabled:cursor-default`}
          >
            <ThumbsUp className="h-4.5 w-4.5" />
            {supported ? `You support this report · ${record.upvotes}` : `Support this report · ${record.upvotes}`}
          </button>
          <p className="mt-2 hidden text-center text-[12.5px] text-muted sm:block">More supporters move a report up the ledger. One vote per device.</p>
        </div>
      </div>
    </div>
  );
}
