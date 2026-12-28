import crypto from 'crypto';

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

const SENTRY_TARGET = parseSentryDsn(process.env.SENTRY_DSN);

export function isSentryConfigured() {
  return Boolean(SENTRY_TARGET);
}

/**
 * Lightweight, zero-dependency Sentry Envelope reporter for Express errors.
 * Safely strips sensitive headers and sends asynchronously without blocking HTTP responses.
 */
export function captureServerException(err, req = null) {
  if (!SENTRY_TARGET || !err) return;

  try {
    const eventId = crypto.randomBytes(16).toString('hex');
    const timestamp = new Date().toISOString();
    const message = String(err?.message || err || 'Unknown server error').slice(0, 500);
    const stackLines = String(err?.stack || '')
      .split('\n')
      .slice(1, 20)
      .map((line) => line.trim())
      .filter(Boolean);

    const envelopeHeader = JSON.stringify({
      event_id: eventId,
      dsn: SENTRY_TARGET.dsn,
      sent_at: timestamp,
    });

    const itemHeader = JSON.stringify({ type: 'event' });
    const eventBody = JSON.stringify({
      event_id: eventId,
      timestamp: Date.now() / 1000,
      platform: 'node',
      level: 'error',
      environment: process.env.NODE_ENV || 'development',
      server_name: 'devtracker-api',
      exception: {
        values: [
          {
            type: err?.name || 'Error',
            value: message,
            stacktrace: {
              frames: stackLines.map((line) => ({ function: line })).reverse(),
            },
          },
        ],
      },
      request: req
        ? {
            method: req.method,
            url: `${req.baseUrl || ''}${req.path || ''}`.slice(0, 200),
          }
        : undefined,
      user: req?.user?.id ? { id: String(req.user.id) } : undefined,
    });

    const body = `${envelopeHeader}\n${itemHeader}\n${eventBody}\n`;

    void fetch(SENTRY_TARGET.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${SENTRY_TARGET.key}, sentry_client=devtracker-node/1.0`,
      },
      body,
      signal: AbortSignal.timeout(4000),
    }).catch(() => {
      // Never crash request handling if Sentry is unreachable
    });
  } catch {
    // ignore serialization errors
  }
}
