import { t } from '../i18n';

/** Turns a scene-loading failure (Cesium RequestErrorEvent, Error, …) into a reason a person can act on. */
export function describeSourceError(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e !== 'object' || e === null || !('statusCode' in e)) return t('err.unknown');
  const { statusCode, response } = e as { statusCode?: number; response?: unknown };
  const message = extractMessage(response);
  if (/has not been used|is disabled|SERVICE_DISABLED/i.test(message)) return t('err.mapTilesDisabled');
  if (/are blocked|API_KEY_SERVICE_BLOCKED/i.test(message)) return t('err.keyBlocked');
  if (/referer|referrer/i.test(message)) return t('err.referrer');
  if (/not valid|API_KEY_INVALID/i.test(message)) return t('err.keyInvalid');
  if (/asset .*not allowed|asset .*not found/i.test(message) || statusCode === 404)
    return t('err.ionAsset');
  if (statusCode === 401) return t('err.ion401');
  if (statusCode === 429) return t('err.quota');
  const status = statusCode ?? '?';
  return message ? t('err.serverDetail', { status, message }) : t('err.server', { status });
}

function extractMessage(response: unknown): string {
  let body = response;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return body as string;
    }
  }
  // Google nests {error:{message,status,details}}; Cesium ion returns {code,message} at the top level.
  const top = body as { message?: unknown; error?: { message?: unknown; status?: unknown; details?: { reason?: unknown }[] } } | null;
  const error = top?.error;
  const parts = [top?.message, error?.message, error?.status, ...(error?.details ?? []).map((d) => d.reason)];
  return parts.filter((p): p is string => typeof p === 'string').join(' ');
}

export interface SourceDescriptor {
  id: string;
  label: string;
  /** Set when the source cannot even be tried (e.g. its key is not configured). */
  missingReason?: string;
}

export interface SourceStatus {
  id: string;
  label: string;
  state: 'active' | 'available' | 'unavailable';
  reason?: string;
}

export function sourceStatuses(all: readonly SourceDescriptor[], activeId: string | null, failures: Readonly<Record<string, string>>): SourceStatus[] {
  return all.map(({ id, label, missingReason }) => {
    if (id === activeId) return { id, label, state: 'active' };
    const reason = missingReason ?? failures[id];
    return reason ? { id, label, state: 'unavailable', reason } : { id, label, state: 'available' };
  });
}
