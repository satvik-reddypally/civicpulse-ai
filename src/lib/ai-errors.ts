export type AiErrorKind =
  | 'quota'
  | 'timeout'
  | 'busy'
  | 'model_unavailable'
  | 'thinking_unsupported'
  | 'auth'
  | 'bad_output'
  | 'unknown';

export interface AiFailure {
  kind: AiErrorKind;
  status?: number;
  /** Seconds until the provider says a retry may succeed, when it said so. */
  retryAfterSec?: number;
  /** True when the provider's daily quota (not a per-minute limit) is used up. */
  daily?: boolean;
}

export class AiError extends Error {
  constructor(public failure: AiFailure, detail: string) {
    super(detail);
    this.name = 'AiError';
  }
}

function parseRetrySeconds(raw: string): number | undefined {
  const delay = raw.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/);
  if (delay) return Math.ceil(Number(delay[1]));
  const human = raw.match(/retry in (?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s)?/i);
  if (human && (human[1] || human[2] || human[3])) {
    return Math.ceil(Number(human[1] || 0) * 3600 + Number(human[2] || 0) * 60 + Number(human[3] || 0));
  }
  return undefined;
}

/** Turns whatever the Gemini SDK threw (often a JSON blob inside a message) into a small, typed description. */
export function classifyGeminiError(e: unknown): AiFailure {
  const raw = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  const sdkStatus = typeof (e as { status?: unknown })?.status === 'number' ? (e as { status: number }).status : undefined;
  const jsonCode = raw.match(/"code"\s*:\s*(\d{3})/);
  const status = sdkStatus ?? (jsonCode ? Number(jsonCode[1]) : undefined);

  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    const retryAfterSec = parseRetrySeconds(raw);
    const daily = /PerDay|per day/i.test(raw) || (retryAfterSec ?? 0) > 900;
    return { kind: 'quota', status: 429, retryAfterSec, daily };
  }
  if (status === 504 || /DEADLINE_EXCEEDED|TimeoutError|AbortError|timed? ?out|aborted/i.test(raw)) {
    return { kind: 'timeout', status: status ?? 504 };
  }
  if (status === 503 || status === 500 || /UNAVAILABLE|overloaded|INTERNAL/i.test(raw)) {
    return { kind: 'busy', status };
  }
  if (status === 404 || /NOT_FOUND|no longer available/i.test(raw)) {
    return { kind: 'model_unavailable', status: 404 };
  }
  if (status === 400 && /thinking/i.test(raw)) {
    return { kind: 'thinking_unsupported', status: 400 };
  }
  if (status === 401 || status === 403 || /API key|PERMISSION_DENIED|UNAUTHENTICATED/i.test(raw)) {
    return { kind: 'auth', status };
  }
  return { kind: 'unknown', status };
}

function humanDuration(sec: number): string {
  if (sec < 90) return 'a minute';
  const minutes = Math.round(sec / 60);
  if (minutes < 90) return `${minutes} minutes`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest >= 10 ? `${hours} hour${hours > 1 ? 's' : ''} ${rest} minutes` : `${hours} hour${hours > 1 ? 's' : ''}`;
}

/** The only text a citizen ever sees about an AI failure. Never includes provider details. */
export function friendlyAiMessage(f: AiFailure): { message: string; httpStatus: number } {
  switch (f.kind) {
    case 'quota':
      return {
        message: f.daily
          ? `The AI service has reached its daily limit.${f.retryAfterSec ? ` It should work again in about ${humanDuration(f.retryAfterSec)}.` : ''} Please try again later.`
          : 'The AI service is getting a lot of requests. Please wait a minute and try again.',
        httpStatus: 429,
      };
    case 'timeout':
      return { message: 'The analysis took too long. Please try again. A clear, well-lit photo usually works fastest.', httpStatus: 503 };
    case 'busy':
      return { message: 'The AI service is busy right now. Please try again in a minute.', httpStatus: 503 };
    case 'bad_output':
      return { message: 'The AI gave an answer we could not read. Please try again.', httpStatus: 503 };
    default:
      return { message: 'The AI service is temporarily unavailable. Please try again later.', httpStatus: 503 };
  }
}
