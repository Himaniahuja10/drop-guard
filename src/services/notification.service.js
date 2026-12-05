const nodemailer = require('nodemailer');
const env = require('../config/env');
const Notification = require('../models/Notification');
const qr = require('./qr.service');

const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mask = (text, code) => (code ? text.split(code).join('••••••') : text);

/* ---------------- Email (Nodemailer) ---------------- */
const TIMEOUTS = { connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000 };
const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('Email service timed out')), ms))]);
let transportPromise = null;
const getTransport = () => {
  if (!transportPromise) {
    transportPromise = (async () => {
      if (env.smtp.host && env.smtp.user) {
        return nodemailer.createTransport({
          ...TIMEOUTS,
          host: env.smtp.host,
          port: env.smtp.port,
          secure: env.smtp.port === 465,
          auth: { user: env.smtp.user, pass: env.smtp.pass },
        });
      }
      // No SMTP configured -> free Ethereal test inbox (emails are viewable via a preview link)
      const acct = await nodemailer.createTestAccount();
      console.log('Using Ethereal test mail account:', acct.user);
      return nodemailer.createTransport({
        ...TIMEOUTS,
        host: 'smtp.ethereal.email',
        port: 587,
        auth: { user: acct.user, pass: acct.pass },
      });
    })().catch((err) => {
      transportPromise = null; // allow retry on next call
      throw err;
    });
  }
  return transportPromise;
};

// Brevo HTTP API (HTTPS, port 443). Inline CID images are not supported there, so the QR is sent as a normal attachment.
async function sendViaBrevo({ to, subject, text, html, attachments = [] }) {
  const { key, senderEmail, senderName } = env.brevo;
  const body = {
    sender: { name: senderName, email: senderEmail },
    to: [{ email: to }],
    subject,
    textContent: text,
    htmlContent: (html || `<p>${esc(text)}</p>`).replace(/<img[^>]*cid:pickupqr[^>]*>/g, '<p><i>Your pickup QR is attached (pickup-qr.png).</i></p>'),
  };
  if (attachments.length) {
    body.attachment = attachments.map((a) => ({ name: a.filename, content: Buffer.from(a.content).toString('base64') }));
  }
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`Brevo ${res.status}: ${err.message || 'request failed'}`);
  }
  return {};
}

const useBrevo = () => !!(env.brevo.key && env.brevo.senderEmail);
console.log('Email provider:', useBrevo() ? 'Brevo API' : env.smtp.host ? 'SMTP' : 'Ethereal test inbox (emails are not delivered)');

async function sendEmail(msg) {
  if (useBrevo()) return sendViaBrevo(msg);
  const { to, subject, text, html, attachments } = msg;
  const transport = await withTimeout(getTransport(), 12000);
  const info = await transport.sendMail({ from: env.smtp.from, to, subject, text, html, attachments });
  return { previewUrl: nodemailer.getTestMessageUrl(info) || undefined };
}

/* ---------------- SMS (adapter pattern; mock by default) ---------------- */
const smsProviders = {
  mock: async ({ to, text }) => {
    console.log(`\n📱 [MOCK SMS] to ${to}\n   ${text}\n`);
    return {};
  },
  // twilio: async ({ to, text }) => { ... }   <- plug a real provider in here later
};
const sendSms = (msg) => smsProviders[process.env.SMS_PROVIDER || 'mock'](msg);

/* ---------------- Delivery + persistence ---------------- */
async function record(doc) {
  try {
    await Notification.create(doc);
  } catch (err) {
    console.error('Could not save notification record:', err.message);
  }
}

async function deliverEmail(base, { to, subject, text, html, attachments, code }) {
  const doc = { ...base, channel: 'EMAIL', to, subject, body: mask(text, code) };
  if (!to) return record({ ...doc, status: 'SKIPPED' }), { channel: 'EMAIL', status: 'SKIPPED' };
  try {
    const { previewUrl } = await sendEmail({ to, subject, text, html, attachments });
    await record({ ...doc, status: 'SENT', previewUrl });
    return { channel: 'EMAIL', status: 'SENT', previewUrl };
  } catch (err) {
    console.error('Email failed:', err.message);
    await record({ ...doc, status: 'FAILED', error: err.message });
    return { channel: 'EMAIL', status: 'FAILED', error: err.message };
  }
}

async function deliverSms(base, { to, text, code }) {
  const doc = { ...base, channel: 'SMS', to, body: mask(text, code) };
  if (!to) return record({ ...doc, status: 'SKIPPED' }), { channel: 'SMS', status: 'SKIPPED' };
  try {
    await sendSms({ to, text });
    await record({ ...doc, status: 'SENT' });
    return { channel: 'SMS', status: 'SENT' };
  } catch (err) {
    await record({ ...doc, status: 'FAILED', error: err.message });
    return { channel: 'SMS', status: 'FAILED', error: err.message };
  }
}

// In-app notification: stored in the DB and shown in the resident's Notifications page. Always delivered.
async function deliverApp(base, { subject, text, code }) {
  await record({ ...base, channel: 'APP', subject, body: mask(text, code), status: 'SENT' });
  return { channel: 'APP', status: 'SENT' };
}

/* ---------------- Public API ---------------- */

const receivedMessage = (pkg, recipient, code) => {
  const where = pkg.storageLocation || 'the reception desk';
  const subject = `📦 Package from ${pkg.courier} is waiting at reception`;
  const text =
    `Hi ${recipient.name}, a package from ${pkg.courier} has arrived (ID: ${pkg.trackingId}). ` +
    `It is at ${where}. Your pickup code: ${code}. Show this code or the QR at reception.`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px">
      <h2>📦 You have a package at reception</h2>
      <p>Hi ${esc(recipient.name)}, a package from <b>${esc(pkg.courier)}</b> has arrived.</p>
      <p>Tracking ID: <b>${esc(pkg.trackingId)}</b><br/>Location: ${esc(where)}</p>
      <p>Your pickup code:</p>
      <p style="font-size:32px;letter-spacing:6px;font-weight:bold;margin:4px 0">${esc(code)}</p>
      <p>Or show this QR at reception:</p>
      <img src="cid:pickupqr" width="220" alt="Pickup QR"/>
      <p style="color:#666;font-size:12px">Only share this code with someone you trust to collect on your behalf.</p>
    </div>`;
  const smsText = `Package from ${pkg.courier} at reception. ID ${pkg.trackingId}. Pickup code: ${code}`;
  return { subject, text, html, smsText };
};

/**
 * Step 1 (fast, database only): in-app notification and RECEIVED -> NOTIFIED.
 * Awaited by the request, so staff never wait on mail servers.
 */
exports.notifyInApp = async (pkg, recipient, code) => {
  const { subject, text } = receivedMessage(pkg, recipient, code);
  const base = { user: recipient._id, package: pkg._id, type: 'RECEIVED' };
  const result = await deliverApp(base, { subject, text, code });
  if (pkg.status === 'RECEIVED') {
    pkg.status = 'NOTIFIED';
    pkg.history.push({ status: 'NOTIFIED', note: 'Resident notified in-app' });
    await pkg.save();
  }
  return result;
};

/** Step 2 (slow, network): email + SMS. Run in the background; delivery errors are recorded, not thrown. */
exports.sendExternal = async (pkg, recipient, code) => {
  const { subject, text, html, smsText } = receivedMessage(pkg, recipient, code);
  const base = { user: recipient._id, package: pkg._id, type: 'RECEIVED' };
  const attachments = [{ filename: 'pickup-qr.png', content: await qr.toBuffer(pkg.trackingId, code), cid: 'pickupqr' }];
  return Promise.all([
    deliverEmail(base, { to: recipient.email, subject, text, html, attachments, code }),
    deliverSms(base, { to: recipient.phone, text: smsText, code }),
  ]);
};

/** Security notice to the resident whenever their package leaves the desk. */
exports.notifyCollected = async (pkg, recipient, { byName, byRecipient }) => {
  const base = { user: recipient._id, package: pkg._id, type: 'COLLECTED' };
  const who = byRecipient ? 'you' : byName;
  const subject = `✅ Package ${pkg.trackingId} was collected`;
  const text = `Your package ${pkg.trackingId} (${pkg.courier}) was collected by ${who}. If this wasn't you or someone you authorised, contact reception immediately.`;
  return Promise.all([
    deliverEmail(base, { to: recipient.email, subject, text, html: `<p>${esc(text)}</p>` }),
    deliverSms(base, { to: recipient.phone, text }),
    deliverApp(base, { subject, text }),
  ]);
};

/** Reminder for an uncollected package (sent by the BullMQ worker). */
exports.notifyReminder = async (pkg, recipient, n, total) => {
  const { ageHours } = require('../utils/aging');
  const hours = Math.round(ageHours(pkg.receivedAt));
  const waiting = hours >= 48 ? `${Math.round(hours / 24)} days` : `${hours} hours`;
  const isFinal = n >= total;
  const base = { user: recipient._id, package: pkg._id, type: 'REMINDER' };

  const subject = isFinal
    ? `⚠️ Final reminder: package ${pkg.trackingId} is still uncollected`
    : `⏰ Reminder: package ${pkg.trackingId} is waiting for you`;
  const text =
    `Hi ${recipient.name}, your package from ${pkg.courier} (ID ${pkg.trackingId}) has been waiting at reception for ${waiting}. ` +
    `Open the app to get your pickup QR.` +
    (isFinal ? ' This is the final reminder; reception has been alerted.' : '');

  return Promise.all([
    deliverEmail(base, { to: recipient.email, subject, text, html: `<p>${esc(text)}</p>` }),
    deliverSms(base, { to: recipient.phone, text }),
    deliverApp(base, { subject, text }),
  ]);
};
