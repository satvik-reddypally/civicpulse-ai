import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getServerClient } from '@/lib/supabase-server';
import {
  computeHybridUrgencyScore,
  coordinateOnlyGeocode,
  fetchLiveGovData,
  fetchLiveReverseGeocode,
  fetchLiveWeather,
  fetchNearbyCriticalInfrastructure,
  unavailableGovData,
  unavailableWeather,
} from '@/lib/live-enrichment';
import { analyzeCivicIssueWithGemini, sanitizeCitizenNote } from '@/lib/ai-agent';
import { AiError, friendlyAiMessage } from '@/lib/ai-errors';
import { normalizeImage } from '@/lib/image';
import { withCap } from '@/lib/time';
import { resolveCharter, slaHoursFor } from '@/lib/sla-charter';
import { buildComplaintDraft } from '@/lib/notice';
import { LANGUAGE_NAMES } from '@/lib/languages';
import { addSupport } from '@/lib/support';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { AgentTraceStep } from '@/types/grievance';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
/** The platform stops the function at maxDuration (60 s). Everything below is budgeted to finish before that. */
const REQUEST_BUDGET_MS = 54_000;
/** The location, facility and weather lookups together may use at most this long. */
const ENRICHMENT_CAP_MS = 8_000;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
/** Two reports of the same category within this distance are treated as the same problem. */
const DUPLICATE_RADIUS_M = 60;

function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const a =
    Math.sin(toRad(lat2 - lat1) / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lon2 - lon1) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

export async function GET() {
  try {
    const db = getServerClient();
    const { data, error } = await db.from('grievances').select('*').order('created_at', { ascending: false }).limit(500);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ grievances: data || [] });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const trace: AgentTraceStep[] = [];
  const addStep = (name: string, source: string, detail: string) =>
    trace.push({ step: trace.length + 1, name, source, detail, timestamp: new Date().toISOString() });

  const ip = clientIp(req.headers);
  const deadlineAt = Date.now() + REQUEST_BUDGET_MS;
  const limit = rateLimit(`triage:${ip}`, 6, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: `Too many reports from this connection. Try again in ${Math.ceil(limit.retryAfterSec / 60)} minute(s).` },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } }
    );
  }

  try {
    const db = getServerClient();
    const formData = await req.formData();
    const imageFile = formData.get('image');

    const latitude = parseFloat(String(formData.get('latitude') ?? ''));
    const longitude = parseFloat(String(formData.get('longitude') ?? ''));
    if (!imageFile || typeof imageFile === 'string') {
      return NextResponse.json({ error: 'Add a photo of the problem to continue.' }, { status: 400 });
    }
    if (!isFinite(latitude) || !isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      return NextResponse.json({ error: 'Set a valid location on the map to continue.' }, { status: 400 });
    }
    const declaredType = (imageFile.type || 'image/jpeg').toLowerCase();
    if (!ALLOWED_IMAGE_TYPES.includes(declaredType)) {
      return NextResponse.json({ error: 'Use a JPEG, PNG, WebP or HEIC photo.' }, { status: 415 });
    }
    if (imageFile.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: 'That photo is larger than 8 MB. Choose a smaller one.' }, { status: 413 });
    }

    const citizenNote = sanitizeCitizenNote(String(formData.get('citizen_note') ?? ''));
    const requestedLanguage = String(formData.get('citizen_language') ?? 'English');
    const language = LANGUAGE_NAMES.includes(requestedLanguage) ? requestedLanguage : 'English';
    const deviceId = (req.headers.get('x-device-id') || '').slice(0, 80);

    // Every photo is brought to the same shape first: upright, at most 1280 px, JPEG. Smaller and uniform
    // requests are faster for the model, and re-encoding drops camera metadata such as GPS.
    const original = Buffer.from(await imageFile.arrayBuffer());
    const photo = await normalizeImage(original, declaredType);
    const buffer = photo.buffer;
    const mimeType = photo.mimeType;
    const base64Image = buffer.toString('base64');

    // Side lookups run in parallel and are capped. A slow one is replaced by a neutral fallback, so a
    // report is never held back by a third-party service.
    const [geo, nearbyPlaces, weather] = await Promise.all([
      withCap(fetchLiveReverseGeocode(latitude, longitude), ENRICHMENT_CAP_MS, coordinateOnlyGeocode(latitude, longitude)),
      withCap(fetchNearbyCriticalInfrastructure(latitude, longitude), ENRICHMENT_CAP_MS, []),
      withCap(fetchLiveWeather(latitude, longitude), ENRICHMENT_CAP_MS, unavailableWeather()),
    ]);

    addStep(
      'Photo prepared',
      'CivicPulse',
      photo.normalized
        ? `Resized to at most 1280 px and re-encoded as JPEG (${Math.round(original.length / 1024)} KB to ${Math.round(buffer.length / 1024)} KB). Camera metadata was removed.`
        : `Kept the original ${Math.round(original.length / 1024)} KB file (it could not be re-encoded).`
    );
    addStep(
      'Reverse geocode and 500 m scan',
      'OpenStreetMap (Nominatim, Overpass)',
      `Located "${geo.address}". Found ${nearbyPlaces.length} schools, hospitals or emergency facilities within 500 m.`
    );
    addStep(
      'Live weather',
      'Open-Meteo',
      `${weather.temperature_c} C, ${weather.precipitation_mm} mm precipitation, wind ${weather.wind_speed_kmh} km/h (${weather.weather_condition}).`
    );

    // Air quality only matters for pollution reports and is not part of the prompt, so it loads while Gemini works.
    const govPromise = withCap(fetchLiveGovData(geo.state, geo.city), 20_000, unavailableGovData());

    const ai = await analyzeCivicIssueWithGemini({
      imageBase64: base64Image,
      mimeType,
      citizenNote,
      regionalLanguage: language,
      address: geo.address,
      city: geo.city,
      state: geo.state,
      nearbyPlaces,
      weather,
      deadlineAt,
    });
    const govData = await govPromise;
    addStep(
      'Air-quality registry',
      'Data.gov.in (CPCB)',
      `${govData.total_records_fetched} station records. PM2.5: ${govData.pm25}, status: ${govData.aqi_status}.`
    );

    if (!ai.is_valid_civic_issue) {
      return NextResponse.json(
        {
          error: `This photo was not accepted: ${
            ai.rejection_reason || 'it does not appear to show a public civic issue.'
          } Take a clear photo of the problem and try again.`,
        },
        { status: 422 }
      );
    }

    const charter = resolveCharter(ai.charter_id);
    const slaHours = slaHoursFor(charter, ai.ai_severity_score);
    addStep(
      'Vision triage',
      'Google Gemini',
      `Category "${ai.category}", severity ${ai.ai_severity_score}/10. ${ai.severity_reasoning}`
    );
    addStep(
      'Charter lookup',
      'Reference SLA charter',
      `"${charter.label}" is handled by ${charter.department}. Target ${slaHours} h (range ${charter.slaMinHours}-${charter.slaMaxHours} h, tighter for higher severity).`
    );

    const { urgency_score, priority_level, breakdown } = computeHybridUrgencyScore(
      ai.ai_severity_score,
      nearbyPlaces.length,
      weather
    );
    addStep(
      'Urgency score',
      'CivicPulse scoring',
      `${urgency_score}/100 (${priority_level}): severity ${breakdown.severity_points} + nearby facilities ${breakdown.proximity_points} + weather ${breakdown.weather_points}.`
    );

    // Duplicate check: support the existing report instead of cluttering the ledger.
    const delta = DUPLICATE_RADIUS_M / 111000;
    const since = new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString();
    const { data: nearby } = await db
      .from('grievances')
      .select('*')
      .eq('category', ai.category)
      .neq('status', 'RESOLVED')
      .gte('latitude', latitude - delta)
      .lte('latitude', latitude + delta)
      .gte('longitude', longitude - delta * 1.3)
      .lte('longitude', longitude + delta * 1.3)
      .gte('created_at', since)
      .limit(10);
    const duplicate = (nearby ?? [])
      .map((r) => ({ r, d: distanceMeters(latitude, longitude, Number(r.latitude), Number(r.longitude)) }))
      .filter((x) => x.d <= DUPLICATE_RADIUS_M)
      .sort((a, b) => a.d - b.d)[0];

    if (duplicate) {
      const result = await addSupport(db, String(duplicate.r.id), deviceId || ip);
      const record = result.ok ? result.grievance : duplicate.r;
      return NextResponse.json({ duplicate: true, counted: result.ok ? result.counted : false, data: record }, { status: 200 });
    }

    // Store the evidence only after the photo has passed verification.
    const fileExt = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : mimeType.includes('hei') ? 'heic' : 'jpg';
    const fileName = `report_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
    const { error: uploadError } = await db.storage
      .from('civic-evidence')
      .upload(fileName, buffer, { contentType: mimeType, upsert: false });
    if (uploadError) {
      throw new Error(`The photo could not be stored (${uploadError.message}). Check the "civic-evidence" storage bucket.`);
    }
    const imageUrl = db.storage.from('civic-evidence').getPublicUrl(fileName).data.publicUrl;
    addStep('Evidence stored', 'Supabase Storage', `Saved the photo (${Math.round(buffer.length / 1024)} KB) to the public evidence bucket.`);

    const id = randomUUID();
    const origin = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin;
    const nearbyLabels = nearbyPlaces.map((p) => `${p.name} (${p.type}, ${p.distance_meters} m)`);
    const complaint = buildComplaintDraft({
      title: ai.title,
      city: geo.city,
      department: charter.department,
      address: geo.address,
      latitude,
      longitude,
      complaintBody: ai.complaint_body,
      severity: ai.ai_severity_score,
      urgency: urgency_score,
      priority: priority_level,
      slaHours,
      nearby: nearbyLabels,
      weatherLine: `${weather.temperature_c} C, ${weather.weather_condition}, ${weather.precipitation_mm} mm precipitation`,
      evidenceUrl: imageUrl,
      recordUrl: `${origin}/?report=${id}`,
      date: new Date(),
    });

    const row = {
      id,
      title: ai.title,
      category: ai.category,
      responsible_department: charter.department,
      priority_level,
      urgency_score,
      statutory_sla_hours: slaHours,
      ai_summary: ai.english_summary,
      citizen_note: citizenNote,
      citizen_language: language,
      regional_citizen_explainer: ai.regional_summary,
      formal_legal_notice: complaint,
      image_url: imageUrl,
      latitude,
      longitude,
      address_display: geo.address,
      upvotes: 1,
      status: 'OPEN',
      live_weather_context: {
        address_display: geo.address,
        nearby_critical_infrastructure: nearbyLabels,
        nearby_places: nearbyPlaces,
        weather,
        air_quality: govData,
        score_breakdown: breakdown,
        severity_score: ai.ai_severity_score,
        severity_reasoning: ai.severity_reasoning,
        charter_id: charter.id,
      },
      agent_execution_trace: trace,
    };

    const { data: inserted, error: dbError } = await db.from('grievances').insert([row]).select().single();
    if (dbError) {
      await db.storage.from('civic-evidence').remove([fileName]);
      throw new Error(`The report could not be saved (${dbError.message}).`);
    }

    // The creator's own device has implicitly supported it; record that so they cannot vote again.
    if (deviceId) await addSupportMarker(db, id, deviceId);

    return NextResponse.json({ duplicate: false, data: inserted }, { status: 201 });
  } catch (err: unknown) {
    // The full detail goes to the server log. The citizen only ever sees a short, plain message.
    if (err instanceof AiError) {
      console.error('[api/triage] AI failure:', err.failure.kind, err.message);
      const { message, httpStatus } = friendlyAiMessage(err.failure);
      return NextResponse.json(
        { error: message, code: err.failure.kind, retryAfterSec: err.failure.retryAfterSec },
        { status: httpStatus, headers: err.failure.retryAfterSec ? { 'Retry-After': String(err.failure.retryAfterSec) } : undefined }
      );
    }
    const detail = err instanceof Error ? err.message : 'Unexpected server error';
    console.error('[api/triage] failed:', detail);
    const message = /GEMINI_API_KEY|Supabase is not configured/i.test(detail)
      ? 'The service is not fully set up yet. Please try again later.'
      : detail.length > 220
        ? 'Something went wrong while saving your report. Please try again.'
        : detail;
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** Marks the author's device as having supported their own report without changing the count. */
async function addSupportMarker(db: ReturnType<typeof getServerClient>, id: string, deviceId: string) {
  const { createHash } = await import('crypto');
  const hash = createHash('sha256')
    .update(`${process.env.VOTE_SALT || 'civicpulse'}:${deviceId}`)
    .digest('hex')
    .slice(0, 40);
  await db.from('grievance_votes').insert({ grievance_id: id, voter_hash: hash });
}
