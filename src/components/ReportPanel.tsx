'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, Crosshair, ImagePlus, LoaderCircle, Mic, TriangleAlert } from 'lucide-react';
import type { GrievanceRecord } from '@/types/grievance';
import { LANGUAGES, languageTag } from '@/lib/languages';
import { getDeviceId } from '@/lib/device';
import { transcriptFromResults, type SpeechResultLike } from '@/lib/speech';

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
  /** The city shortcuts, map and legend. Rendered inside step 2 so it sits between the photo and the description on phones. */
  mapSlot: React.ReactNode;
}

// Serverless hosts reject large request bodies, and phone photos are often over 4 MB. Shrink first.
async function compressImage(file: File, maxSide = 1280, quality = 0.8): Promise<File> {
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
    <div className="mb-2 flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-[13px] font-bold text-paper" aria-hidden="true">
          {n}
        </span>
        <h3 className="text-[15px] font-semibold">{children}</h3>
      </div>
      {hint}
    </div>
  );
}

export default function ReportPanel({ lat, lon, onLocate, onResult, mapSlot }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [language, setLanguage] = useState('English');
  const [voiceLang, setVoiceLang] = useState('English');
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => () => recRef.current?.stop(), []);

  const onPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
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
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const w = window as unknown as Record<string, unknown>;
    const Ctor = (w.SpeechRecognition || w.webkitSpeechRecognition) as (new () => SpeechRecognitionLike) | undefined;
    if (!Ctor) {
      setError('Voice input works in Chrome, Edge and Safari. In this browser, please type the description.');
      return;
    }
    setError(null);
    const rec = new Ctor();
    rec.lang = languageTag(voiceLang);
    rec.continuous = false;
    rec.interimResults = true;

    // Whatever was typed before dictation starts; the spoken text is added after it, replacing itself as it grows.
    const base = note.trim();
    rec.onstart = () => setListening(true);
    rec.onend = () => {
      setListening(false);
      recRef.current = null;
    };
    rec.onerror = (e) => {
      setListening(false);
      const reason = e?.error;
      if (reason === 'aborted') return;
      if (reason === 'not-allowed' || reason === 'service-not-allowed') {
        setError('Microphone access is blocked. Allow it in your browser settings, or type the description.');
      } else if (reason === 'language-not-supported') {
        setError(`This browser cannot recognise ${voiceLang} by voice. Try Chrome, or type the description.`);
      } else if (reason === 'no-speech') {
        setError('No speech was heard. Tap the button and try again.');
      } else if (reason === 'network') {
        setError('Voice input needs an internet connection.');
      } else {
        setError('Voice input stopped. Please try again.');
      }
    };
    rec.onresult = (ev) => {
      const { final, interim } = transcriptFromResults(ev.results);
      const spoken = [final, interim].filter(Boolean).join(' ');
      setNote([base, spoken].filter(Boolean).join(' ').slice(0, 500));
    };
    recRef.current = rec;
    try {
      rec.start();
    } catch {
      setError('Voice input could not start. Please try again.');
    }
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
      // Never print a raw provider message: cap the length so nothing can overflow the form.
      const text = err instanceof Error ? err.message : '';
      setError(text && text.length <= 300 ? text : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const card = 'rounded-md border border-line bg-surface';
  const linkBtn = 'flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1.5 text-[14px] font-semibold';

  return (
    <form onSubmit={submit} aria-busy={busy} className="grid gap-6 lg:grid-cols-12">
      {/* Step 1: photo */}
      <div className={`${card} lg:col-span-5 lg:col-start-1 lg:row-start-1`}>
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-2xl font-bold">Report an issue</h2>
          <p className="mt-1 text-[15px] text-muted">Three quick steps. You do not need an account.</p>
        </div>
        <div className="px-5 py-5">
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
                <ImagePlus className="h-7 w-7 text-sign" strokeWidth={1.75} />
                <span className="text-[15px] font-semibold">Choose or upload a photo</span>
                <span className="max-w-[30ch] text-[13px] text-muted">From your gallery or files. A clear shot of a pothole, garbage pile, leak or broken light works best.</span>
              </span>
            )}
            <input id="photo" type="file" accept="image/*" onChange={onPhoto} className="sr-only" />
          </label>

          {/* A second input that opens the camera directly. Shown on touch devices only. */}
          <input ref={cameraRef} id="photo-camera" type="file" accept="image/*" capture="environment" onChange={onPhoto} className="sr-only" tabIndex={-1} aria-hidden="true" />
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="mt-3 hidden min-h-11 w-full items-center justify-center gap-2 rounded border border-line bg-surface px-4 py-2.5 text-[15px] font-semibold hover:border-sign pointer-coarse:flex"
          >
            <Camera className="h-5 w-5 text-sign" strokeWidth={1.75} /> Take a photo now
          </button>
        </div>
      </div>

      {/* Step 2: the map */}
      <div className={`${card} flex flex-col px-5 py-5 lg:col-span-7 lg:col-start-6 lg:row-span-2 lg:row-start-1`}>
        <StepTitle
          n={2}
          hint={
            <button
              type="button"
              onClick={locate}
              disabled={locating}
              className={`${linkBtn} text-sign hover:bg-raised disabled:opacity-60`}
            >
              {locating ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}
              Use my location
            </button>
          }
        >
          Place the pin
        </StepTitle>
        <p className="mb-4 rounded border border-line bg-raised px-3.5 py-2.5 text-[14px]">
          <span className="text-muted">Tap the map or drag the yellow pin. Pin at </span>
          <span className="whitespace-nowrap font-semibold tnum">
            {lat.toFixed(5)}, {lon.toFixed(5)}
          </span>
        </p>
        <div className="flex flex-1 flex-col">{mapSlot}</div>
      </div>

      {/* Step 3: description and send */}
      <div className={`${card} flex flex-col lg:col-span-5 lg:col-start-1 lg:row-start-2`}>
        <div className="flex-1 space-y-5 px-5 py-5">
          <div>
            <StepTitle
              n={3}
              hint={
                <button
                  type="button"
                  onClick={dictate}
                  className={`${linkBtn} ${listening ? 'bg-danger text-white' : 'text-sign hover:bg-raised'}`}
                >
                  <Mic className="h-4 w-4" />
                  {listening ? 'Stop listening' : 'Speak instead'}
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
            <div className="mt-2.5 flex items-center gap-2 text-[13.5px]">
              <label htmlFor="voice-lang" className="text-muted">Voice language</label>
              <select
                id="voice-lang"
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value)}
                disabled={listening}
                className="min-w-0 rounded border border-line bg-surface px-2.5 py-1.5 text-[13.5px] text-ink focus:border-sign focus:outline-none"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.name} value={l.name}>
                    {l.name === l.native ? l.name : `${l.name} (${l.native})`}
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {EXAMPLES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setNote(t)}
                  className="rounded-full border border-line bg-surface px-3 py-1.5 text-[13px] text-muted hover:border-sign hover:text-ink"
                >
                  {t}
                </button>
              ))}
            </div>

            <label htmlFor="lang" className="mb-1.5 mt-4 block text-[14px] font-semibold">
              Explain the result to me in
            </label>
            <select id="lang" value={language} onChange={(e) => { setLanguage(e.target.value); setVoiceLang(e.target.value); }} className={field}>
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
              <span className="min-w-0 [overflow-wrap:anywhere]">{error}</span>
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
      </div>
    </form>
  );
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onresult: ((ev: { results: ArrayLike<SpeechResultLike> }) => void) | null;
  start: () => void;
  stop: () => void;
}
