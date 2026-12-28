function parseSentryDsn(rawDsn = '') {
  const clean = String(rawDsn || '').trim();
  if (!clean) return null;
  try {
    const parsed = new URL(clean);
    const key = parsed.username;
    const projectId = parsed.pathname.replace(/^\/+/, '').split('/')[0];
    if (!key || !projectId || !parsed.host) return null;
    return {
      dsn: clean,
      key,
      endpoint: `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`,
    };
  } catch {
    return null;
  }
}

const SENTRY_TARGET = parseSentryDsn(import.meta.env?.VITE_SENTRY_DSN || '');

export function captureClientException(err, context = '') {
  if (!SENTRY_TARGET || !err) return;
  try {
    const eventId = Array.from(window.crypto.getRandomValues(new Uint8Array(16)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const envelopeHeader = JSON.stringify({
      event_id: eventId,
      dsn: SENTRY_TARGET.dsn,
      sent_at: new Date().toISOString(),
    });
    const eventBody = JSON.stringify({
      event_id: eventId,
      timestamp: Date.now() / 1000,
      platform: 'javascript',
      level: 'error',
      environment: import.meta.env?.MODE || 'production',
      exception: {
        values: [
          {
            type: err?.name || 'Error',
            value: String(err?.message || err).slice(0, 500),
          },
        ],
      },
      extra: context ? { context } : undefined,
      request: {
        url: window.location?.href?.slice(0, 200),
      },
    });
    const payload = `${envelopeHeader}\n{"type":"event"}\n${eventBody}\n`;
    void fetch(SENTRY_TARGET.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${SENTRY_TARGET.key}, sentry_client=devtracker-web/1.0`,
      },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Never break UI if telemetry fails
  }
}

export function initClientErrorMonitoring() {
  if (!SENTRY_TARGET || typeof window === 'undefined') return;
  window.addEventListener('error', (event) => {
    if (event?.error) captureClientException(event.error, 'window.error');
  });
  window.addEventListener('unhandledrejection', (event) => {
    if (event?.reason) captureClientException(event.reason, 'unhandledrejection');
  });
}
