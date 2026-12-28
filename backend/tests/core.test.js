import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hashPassword,
  signJwt,
  validatePasswordStrength,
  verifyJwt,
  verifyPassword,
} from '../utils/authCrypto.js';
import { getLimitsForPlan, normalizeDailyUsage } from '../utils/aiQuota.js';
import { normalizeUrlKey, parseRssOrAtomFeed } from '../utils/feedParser.js';
import { normalizeReminder } from '../utils/reminderRules.js';
import { isCleanDeveloperRepo } from '../routes/devHubRoutes.js';
import { isAdminEmail, isLifetimeProEmail } from '../middleware/authMiddleware.js';

test('authCrypto hashes and verifies passwords with salted scrypt', () => {
  const hash = hashPassword('StrongPass123!');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(verifyPassword('StrongPass123!', hash), true);
  assert.equal(verifyPassword('WrongPass123!', hash), false);
});

test('authCrypto validates password strength rules', () => {
  assert.notEqual(validatePasswordStrength('short1'), '');
  assert.notEqual(validatePasswordStrength('onlyletters'), '');
  assert.equal(validatePasswordStrength('ValidPass99'), '');
});

test('authCrypto signs and verifies JWT payloads', () => {
  const token = signJwt({ sub: 'user_123', email: 'test@example.com', tv: 2 });
  const decoded = verifyJwt(token);
  assert.equal(decoded.sub, 'user_123');
  assert.equal(decoded.tv, 2);
  assert.equal(verifyJwt(`${token}tampered`), null);
});

test('aiQuota returns proper plan limits and resets usage on a new day', () => {
  const freeLimits = getLimitsForPlan('free', false);
  const proLimits = getLimitsForPlan('pro', false);
  assert.ok(proLimits.liveSeconds > freeLimits.liveSeconds);
  assert.ok(proLimits.chatCount > freeLimits.chatCount);

  const stale = normalizeDailyUsage(
    { dateISO: '2025-01-01', chatCount: 25, ttsCount: 10, liveSeconds: 400 },
    '2026-12-28'
  );
  assert.equal(stale.chatCount, 0);
  assert.equal(stale.ttsCount, 0);
  assert.equal(stale.liveSeconds, 0);

  const sameDay = normalizeDailyUsage(
    { dateISO: '2026-12-28', chatCount: 7, ttsCount: 3, liveSeconds: 120 },
    '2026-12-28'
  );
  assert.equal(sameDay.chatCount, 7);
  assert.equal(sameDay.liveSeconds, 120);
});

test('feedParser parses RSS items and strips UTM query keys', () => {
  const sampleXml = `<?xml version="1.0"?>
    <rss version="2.0"><channel>
      <item>
        <title><![CDATA[RTX 6090 &amp; GPU Benchmark News]]></title>
        <link>https://example.com/gpu-news?utm_source=rss</link>
        <description><![CDATA[<p>Next-gen graphics card review.</p>]]></description>
        <pubDate>Mon, 28 Dec 2026 10:00:00 GMT</pubDate>
      </item>
    </channel></rss>`;

  const items = parseRssOrAtomFeed(sampleXml, { source: 'TestFeed', limit: 5 });
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'RTX 6090 & GPU Benchmark News');
  assert.equal(items[0].summary, 'Next-gen graphics card review.');
  assert.equal(
    normalizeUrlKey('https://www.example.com/gpu-news/?utm_source=rss&utm_medium=web'),
    'example.com/gpu-news'
  );
});

test('isCleanDeveloperRepo filters VPN/spam repos and keeps real dev tools', () => {
  assert.equal(
    isCleanDeveloperRepo({
      name: 'vpn-tizi-fanqiang',
      description: 'free proxy shadowsocks v2ray node',
      topics: ['ai-tools'],
    }),
    false
  );
  assert.equal(
    isCleanDeveloperRepo({
      name: 'ollama',
      description: 'Get up and running with large language models locally.',
      topics: ['llm', 'ai-tools'],
    }),
    true
  );
});

test('reminderRules normalizes custom reminder schedules safely', () => {
  const rem = normalizeReminder({
    enabled: true,
    type: 'custom',
    customMode: 'nth_weekday_of_month',
    weekOfMonth: 2,
    nthWeekday: 3,
    time: '09:30',
  });
  assert.equal(rem.enabled, true);
  assert.equal(rem.type, 'custom');
  assert.equal(rem.customMode, 'nth_weekday_of_month');
  assert.equal(rem.time, '09:30');
});

test('isAdminEmail enforces ADMIN_EMAILS strictly and falls back to SMTP_USER when unset', () => {
  const prevAdmin = process.env.ADMIN_EMAILS;
  const prevLifetime = process.env.LIFETIME_PRO_EMAILS;
  const prevSmtp = process.env.SMTP_USER;
  try {
    process.env.SMTP_USER = 'noreply@devtracker.example';
    process.env.ADMIN_EMAILS = 'hannanitx@gmail.com';
    process.env.LIFETIME_PRO_EMAILS = 'hannanitx@gmail.com, vip@example.com';

    assert.equal(isAdminEmail('hannanitx@gmail.com'), true);
    assert.equal(isAdminEmail('HANNANITX@GMAIL.COM'), true);
    assert.equal(isAdminEmail('noreply@devtracker.example'), false);
    assert.equal(isAdminEmail('other@example.com'), false);

    assert.equal(isLifetimeProEmail('hannanitx@gmail.com'), true);
    assert.equal(isLifetimeProEmail('vip@example.com'), true);
    assert.equal(isLifetimeProEmail('ordinary@example.com'), false);

    process.env.ADMIN_EMAILS = '';
    assert.equal(isAdminEmail('noreply@devtracker.example'), true);
    assert.equal(isAdminEmail('other@example.com'), false);
  } finally {
    if (prevAdmin === undefined) delete process.env.ADMIN_EMAILS;
    else process.env.ADMIN_EMAILS = prevAdmin;
    if (prevLifetime === undefined) delete process.env.LIFETIME_PRO_EMAILS;
    else process.env.LIFETIME_PRO_EMAILS = prevLifetime;
    if (prevSmtp === undefined) delete process.env.SMTP_USER;
    else process.env.SMTP_USER = prevSmtp;
  }
});
