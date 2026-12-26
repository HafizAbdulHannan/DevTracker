import fs from 'fs';
import path from 'path';
import nodemailer from 'nodemailer';
import * as webpushMod from 'web-push';
import { getDataDir } from '../utils/localStore.js';

const webpush = webpushMod.default || webpushMod;

let vapidKeysCache = null;
let mailTransporter = null;

function loadOrCreateVapidKeys() {
  if (vapidKeysCache) return vapidKeysCache;

  const envPub = String(process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPriv = String(process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject =
    String(process.env.VAPID_SUBJECT || '').trim() ||
    (process.env.SMTP_USER ? `mailto:${process.env.SMTP_USER.trim()}` : 'mailto:reminders@devtracker.local');

  if (envPub && envPriv) {
    vapidKeysCache = { publicKey: envPub, privateKey: envPriv, subject };
    webpush.setVapidDetails(subject, envPub, envPriv);
    return vapidKeysCache;
  }

  const keyFile = path.join(getDataDir(), '.vapid-keys.json');
  try {
    if (fs.existsSync(keyFile)) {
      const parsed = JSON.parse(fs.readFileSync(keyFile, 'utf8'));
      if (parsed?.publicKey && parsed?.privateKey) {
        vapidKeysCache = { ...parsed, subject };
        webpush.setVapidDetails(subject, parsed.publicKey, parsed.privateKey);
        return vapidKeysCache;
      }
    }
  } catch (err) {
    console.warn('[WebPush] Could not read cached VAPID keys:', err.message);
  }

  const generated = webpush.generateVAPIDKeys();
  try {
    fs.writeFileSync(keyFile, JSON.stringify(generated, null, 2), { encoding: 'utf8', mode: 0o600 });
  } catch (err) {
    console.warn('[WebPush] Could not save VAPID keys to disk:', err.message);
  }
  vapidKeysCache = { ...generated, subject };
  webpush.setVapidDetails(subject, generated.publicKey, generated.privateKey);
  return vapidKeysCache;
}

export function getVapidPublicKey() {
  return loadOrCreateVapidKeys().publicKey;
}

export function isEmailConfigured() {
  return Boolean(
    String(process.env.SMTP_USER || '').trim() &&
      String(process.env.SMTP_PASS || '').trim()
  );
}

function getTransporter() {
  if (!isEmailConfigured()) return null;
  if (mailTransporter) return mailTransporter;

  const host = String(process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? String(process.env.SMTP_SECURE).toLowerCase() === 'true'
      : port === 465;

  mailTransporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user: String(process.env.SMTP_USER).trim(),
      pass: String(process.env.SMTP_PASS).trim(),
    },
  });
  return mailTransporter;
}

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function sendReminderEmail({
  to,
  userName = '',
  taskTitle,
  category = 'Task',
  priority = 'medium',
  targetMinutes = 0,
  triggerLabel = 'Task Reminder',
  isTest = false,
}) {
  if (!to) {
    return { sent: false, reason: 'Recipient email address is missing.' };
  }
  if (!isEmailConfigured()) {
    return {
      sent: false,
      reason: 'SMTP_USER and SMTP_PASS are not configured in backend/.env yet.',
    };
  }

  const transporter = getTransporter();
  const appUrl =
    String(process.env.APP_URL || '').trim() ||
    String(process.env.CLIENT_URL || 'http://localhost:5173')
      .split(',')[0]
      .trim() ||
    'http://localhost:5173';
  const from =
    String(process.env.SMTP_FROM || '').trim() ||
    `DevTracker Reminders <${String(process.env.SMTP_USER).trim()}>`;

  const firstName = String(userName || '').trim().split(/\s+/)[0] || 'there';
  const subject = isTest
    ? `DevTracker Test Reminder — Email Alerts Active`
    : `Reminder: ${taskTitle} (${triggerLabel})`;

  const textBody = [
    `Hi ${firstName},`,
    '',
    isTest
      ? 'This is a real test email from DevTracker confirming that background task reminders are active for your account.'
      : `Time to complete your scheduled task: "${taskTitle}"`,
    `Schedule: ${triggerLabel}`,
    `Category: ${category} | Priority: ${priority}${targetMinutes > 0 ? ` | Target: ${targetMinutes}m` : ''}`,
    '',
    `Open DevTracker: ${appUrl}`,
    '',
    '— DevTracker · An AI-Based Tracker',
  ].join('\n');

  const htmlBody = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f8fafc; padding:28px 16px; color:#0f172a;">
    <div style="max-width:520px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:16px; overflow:hidden;">
      <div style="background:#2563eb; padding:20px 24px; color:#ffffff;">
        <div style="font-size:18px; font-weight:700; letter-spacing:-0.02em;">DevTracker</div>
        <div style="font-size:12px; opacity:0.9; margin-top:2px;">${escapeHtml(triggerLabel)}</div>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 12px; font-size:14px; color:#334155;">Hi <strong>${escapeHtml(firstName)}</strong>,</p>
        <p style="margin:0 0 16px; font-size:15px; line-height:1.5; color:#0f172a;">
          ${
            isTest
              ? 'Your real background email reminders are connected and working! Whenever a task reminder is due — even when your browser is closed — you will receive an email here.'
              : `It is time to complete your task: <strong>${escapeHtml(taskTitle)}</strong>`
          }
        </p>
        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:12px 16px; font-size:12px; color:#475569; margin-bottom:20px;">
          <div><strong>Category:</strong> ${escapeHtml(category)}</div>
          <div style="margin-top:4px;"><strong>Priority:</strong> ${escapeHtml(priority)}</div>
          ${
            targetMinutes > 0
              ? `<div style="margin-top:4px;"><strong>Target Time:</strong> ${Number(targetMinutes)} minutes</div>`
              : ''
          }
        </div>
        <a href="${escapeHtml(appUrl)}" style="display:inline-block; background:#2563eb; color:#ffffff; text-decoration:none; font-size:13px; font-weight:600; padding:10px 18px; border-radius:10px;">
          Open DevTracker
        </a>
      </div>
      <div style="padding:14px 24px; border-top:1px solid #f1f5f9; font-size:11px; color:#94a3b8;">
        DevTracker · An AI-Based Tracker · Sent to ${escapeHtml(to)}
      </div>
    </div>
  </div>`;

  try {
    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text: textBody,
      html: htmlBody,
    });
    return { sent: true, messageId: info.messageId, to };
  } catch (err) {
    console.error('[Email Reminder Error]', err.message);
    return { sent: false, reason: err.message || 'SMTP send failed.', to };
  }
}

export async function sendPasswordResetEmail({ to, userName = '', otp, expiresMinutes = 10 }) {
  if (!to || !otp) {
    return { sent: false, reason: 'Email address and reset code are required.' };
  }
  if (!isEmailConfigured()) {
    return {
      sent: false,
      reason: 'SMTP email is not configured on this server.',
    };
  }

  const transporter = getTransporter();
  const from =
    String(process.env.SMTP_FROM || '').trim() ||
    `DevTracker Security <${String(process.env.SMTP_USER).trim()}>`;
  const firstName = String(userName || '').trim().split(/\s+/)[0] || 'there';

  const textBody = [
    `Hi ${firstName},`,
    '',
    `Your DevTracker password reset verification code is: ${otp}`,
    `This code expires in ${expiresMinutes} minutes.`,
    '',
    'If you did not request a password reset, you can safely ignore this email.',
    '',
    '— DevTracker Security',
  ].join('\n');

  const htmlBody = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f4f7fb; padding:28px 16px; color:#0b1528;">
    <div style="max-width:480px; margin:0 auto; background:#ffffff; border:1px solid #dce5f2; border-radius:16px; overflow:hidden;">
      <div style="background:linear-gradient(135deg,#2563eb,#3730a3); padding:20px 24px; color:#ffffff;">
        <div style="font-size:18px; font-weight:700; letter-spacing:-0.02em;">DevTracker Security</div>
        <div style="font-size:12px; opacity:0.9; margin-top:2px;">Password Reset Verification Code</div>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 12px; font-size:14px; color:#2c3e5a;">Hi <strong>${escapeHtml(firstName)}</strong>,</p>
        <p style="margin:0 0 18px; font-size:14px; line-height:1.55; color:#0b1528;">
          Use the 6-digit verification code below to reset your DevTracker password. This code expires in <strong>${Number(expiresMinutes)} minutes</strong>.
        </p>
        <div style="background:#ecf5ff; border:1px solid #c3dcfa; border-radius:12px; padding:18px; text-align:center; margin-bottom:18px;">
          <span style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size:30px; font-weight:700; letter-spacing:0.28em; color:#1d4ed8;">${escapeHtml(otp)}</span>
        </div>
        <p style="margin:0; font-size:12px; color:#5e718f;">
          If you did not request this reset, ignore this email — your password will remain unchanged.
        </p>
      </div>
    </div>
  </div>`;

  try {
    const info = await transporter.sendMail({
      from,
      to,
      subject: `DevTracker Password Reset Code: ${otp}`,
      text: textBody,
      html: htmlBody,
    });
    return { sent: true, messageId: info.messageId, to };
  } catch (err) {
    console.error('[Password Reset Email Error]', err.message);
    return { sent: false, reason: err.message || 'SMTP send failed.', to };
  }
}

export async function sendWebPushNotifications(subscriptions = [], payload = {}) {
  loadOrCreateVapidKeys();
  const list = Array.isArray(subscriptions) ? subscriptions : [];
  if (list.length === 0) {
    return {
      sent: 0,
      failed: 0,
      expiredEndpoints: [],
      reason: 'No background push devices registered yet.',
    };
  }

  const body = JSON.stringify({
    title: payload.title || 'DevTracker Reminder',
    body: payload.body || 'Time to complete your scheduled task.',
    tag: payload.tag || `devtracker-${Date.now()}`,
    url: payload.url || '/',
    taskId: payload.taskId || '',
  });

  let sent = 0;
  let failed = 0;
  const expiredEndpoints = [];

  await Promise.all(
    list.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            expirationTime: sub.expirationTime ?? null,
            keys: sub.keys,
          },
          body,
          { TTL: 3600 }
        );
        sent += 1;
      } catch (err) {
        failed += 1;
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          expiredEndpoints.push(sub.endpoint);
        } else {
          console.warn('[WebPush Send Error]', err?.statusCode || '', err?.message || err);
        }
      }
    })
  );

  return { sent, failed, expiredEndpoints };
}
