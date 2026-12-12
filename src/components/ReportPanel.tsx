'use client';

import React, { useEffect, useState } from 'react';
import { Camera, Crosshair, LoaderCircle, Mic, TriangleAlert } from 'lucide-react';
import type { GrievanceRecord } from '@/types/grievance';
import { LANGUAGES, languageTag } from '@/lib/languages';
import { getDeviceId } from '@/lib/device';

export interface SubmitResult {
  record: GrievanceRecord;
  duplicate: boolean;
  counted?: boolean;
}

interface Props {
  lat: number;
  lon: number;
  onLocate: (lat: number, lon: number) => void;
  onResult: (result: SubmitResult) => void;
}

// Serverless hosts reject large request bodies, and phone photos are often over 4 MB. Shrink first.
async function compressImage(file: File, maxSide = 1600, quality = 0.8): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

const EXAMPLES = ['Open manhole near a school', 'Waterlogged road', 'Overflowing garbage', 'Streetlight not working'];

const field =
  'w-full rounded border border-line bg-surface px-3.5 py-2.5 text-[15px] text-ink placeholder:text-muted/80 focus:border-sign focus:outline-none';

function StepTitle({ n, children, hint }: { n: number; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-[13px] font-bold text-paper" aria-hidden="true">
          {n}
        </span>
        <h3 className="text-[15px] font-semibold">{children}</h3>
      </div>
      {hint}
    </div>
  );
}

export default function ReportPanel({ lat, lon, onLocate, onResult }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [language, setLanguage] = useState('English');
  const [listening, setListening] = useState(false);
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const onPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setError(null);
  };

  const locate = () => {
    if (!navigator.geolocation) {
      setError('This browser cannot share your location. Tap the map to place the pin instead.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onLocate(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setLocating(false);
        setError('Location access was blocked. Tap the map to place the pin instead.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const dictate = () => {
    const w = window as unknown as Record<string, unknown>;
    const Ctor = (w.SpeechRecognition || w.webkitSpeechRecognition) as (new () => SpeechRecognitionLike) | undefined;
    if (!Ctor) {
      setError('Voice input is not available in this browser. Type the description instead.');
      return;
    }
    const rec = new Ctor();
    rec.lang = languageTag(language);
    rec.interimResults = false;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (ev) => {
      const text = ev.results[0][0].transcript;
      setNote((prev) => (prev ? `${prev} ${text}` : text));
    };
    rec.start();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('Add a photo of the problem first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.append('image', await compressImage(file));
      body.append('latitude', String(lat));
      body.append('longitude', String(lon));
      body.append('citizen_note', note);
      body.append('citizen_language', language);

      const res = await fetch('/api/triage', { method: 'POST', body, headers: { 'x-device-id': getDeviceId() } });
      const text = await res.text();
      let json: { error?: string; data?: GrievanceRecord; duplicate?: boolean; counted?: boolean } = {};
      try {
        json = JSON.parse(text);
      } catch {
        /* non-JSON body from the platform, handled below */
      }
      if (!res.ok || !json.data) {
        const fallback =
          res.status === 413 ? 'That photo is too large to upload. Try a smaller one.' : res.status === 504 ? 'The analysis took too long. Please try again.' : 'Something went wrong. Please try again.';
        throw new Error(json.error || fallback);
      }
      if (preview) URL.revokeObjectURL(preview);
      setFile(null);
      setPreview(null);
      setNote('');
      onResult({ record: json.data, duplicate: Boolean(json.duplicate), counted: json.counted });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex h-full flex-col rounded-md border border-line bg-surface" aria-busy={busy}>
      <div className="border-b border-line px-5 py-4">
        <h2 className="font-display text-2xl font-extrabold">Report an issue</h2>
        <p className="mt-1 text-[15px] text-muted">Three quick steps. You do not need an account.</p>
      </div>

      <div className="flex-1 space-y-6 px-5 py-5">
        <div>
          <StepTitle n={1}>Take or choose a photo</StepTitle>
          <label
            htmlFor="photo"
            className="group relative flex min-h-[176px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded border-2 border-dashed border-line bg-raised text-center hover:border-sign"
          >
            {preview ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview} alt="Selected photo of the problem" className="absolute inset-0 h-full w-full object-cover" />
                <span className="absolute bottom-2 right-2 rounded bg-ink/85 px-2.5 py-1 text-[13px] font-semibold text-paper">Change photo</span>
              </>
            ) : (
              <span className="flex flex-col items-center gap-2 p-5">
                <Camera className="h-7 w-7 text-sign" strokeWidth={1.75} />
                <span className="text-[15px] font-semibold">Tap to take or upload a photo</span>
                <span className="max-w-[28ch] text-[13px] text-muted">A clear shot of a pothole, garbage pile, leak or broken light.</span>
              </span>
            )}
            <input id="photo" type="file" accept="image/*" capture="environment" onChange={onPhoto} className="sr-only" />
          </label>
        </div>

        <div>
          <StepTitle
            n={2}
            hint={
              <button
                type="button"
                onClick={locate}
                disabled={locating}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-[14px] font-semibold text-sign hover:bg-raised disabled:opacity-60"
              >
                {locating ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}
                Use my location
              </button>
            }
          >
            Place the pin
          </StepTitle>
          <p className="rounded border border-line bg-raised px-3.5 py-2.5 text-[14px]">
            <span className="text-muted">Tap the map, or drag the yellow pin. Pin at </span>
            <span className="font-semibold tnum">
              {lat.toFixed(5)}, {lon.toFixed(5)}
            </span>
          </p>
        </div>

        <div>
          <StepTitle
            n={3}
            hint={
              <button
                type="button"
                onClick={dictate}
                className={`flex items-center gap-1.5 rounded px-2 py-1 text-[14px] font-semibold ${
                  listening ? 'bg-danger text-white' : 'text-sign hover:bg-raised'
                }`}
              >
                <Mic className="h-4 w-4" />
                {listening ? 'Listening…' : 'Speak instead'}
              </button>
            }
          >
            Describe it <span className="font-normal text-muted">(optional)</span>
          </StepTitle>
          <label htmlFor="note" className="sr-only">Description of the problem</label>
          <textarea
            id="note"
            rows={3}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What is wrong, and any landmark nearby"
            className={field}
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {EXAMPLES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setNote(t)}
                className="rounded-full border border-line bg-surface px-3 py-1 text-[13px] text-muted hover:border-sign hover:text-ink"
              >
                {t}
              </button>
            ))}
          </div>

          <label htmlFor="lang" className="mb-1.5 mt-4 block text-[14px] font-semibold">
            Explain the result to me in
          </label>
          <select id="lang" value={language} onChange={(e) => setLanguage(e.target.value)} className={field}>
            {LANGUAGES.map((l) => (
              <option key={l.name} value={l.name}>
                {l.name === l.native ? l.name : `${l.name} (${l.native})`}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded border border-danger/50 bg-danger/10 px-3.5 py-3 text-[14px]">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
            <span>{error}</span>
          </div>
        )}
      </div>

      <div className="space-y-3 border-t border-line px-5 py-4">
        {busy && (
          <div aria-live="polite">
            <div className="working-bar h-2 rounded-[2px]" />
            <p className="mt-2 text-[13px] text-muted">
              Checking the photo, the location and the weather. This usually takes 15 to 25 seconds.
            </p>
          </div>
        )}
        <button
          type="submit"
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded bg-caution px-4 py-3.5 text-base font-bold text-on-caution hover:brightness-95 disabled:cursor-wait disabled:opacity-70"
        >
          {busy ? (
            <>
              <LoaderCircle className="h-5 w-5 animate-spin" /> Analysing your report
            </>
          ) : (
            'Send report'
          )}
        </button>
        <p className="text-[13px] text-muted">
          Photos and locations are published on the public ledger. Avoid capturing faces or vehicle number plates.
        </p>
      </div>
    </form>
  );
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  onresult: ((ev: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
  start: () => void;
}
