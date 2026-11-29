/**
 * Unified mailer for DineWaves.
 *
 * LOCAL / MOCK MODE (MOCK_EMAILS=true or USE_LOCAL_MOCK_DB=true):
 *   - Nothing is actually sent over SMTP.
 *   - Each email is logged to the console AND appended to the `mock_emails`
 *     collection in local_db.json so you can inspect exactly what would have
 *     been delivered (subject, recipient, body, template key, timestamp).
 *
 * REAL MODE:
 *   - Delegates to a Nodemailer transporter configured from env vars.
 *
 * Every outbound email in the app should go through sendEmail() so there is a
 * single, testable code path.
 */

const { db, admin } = require('../config/db');

const useMockDB = process.env.USE_LOCAL_MOCK_DB === 'true';
// Emails are simulated when explicitly requested OR whenever we're on the mock DB.
const MOCK_EMAILS = process.env.MOCK_EMAILS === 'true' || useMockDB;

const DEFAULT_FROM = '"DineWaves Support" <connect@dinewaves.com>';

let _transporter = null;
function getTransporter() {
  if (_transporter) return _transporter;
  // Lazy-require nodemailer so mock-only local runs don't need it configured.
  const nodemailer = require('nodemailer');
  _transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.hostinger.com',
    port: parseInt(process.env.EMAIL_PORT, 10) || 465,
    secure: process.env.EMAIL_SECURE !== 'false',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  });
  return _transporter;
}

/**
 * Persist a simulated email into the mock_emails collection.
 * Best-effort: never throw from here (email must not break business flows).
 */
async function storeMockEmail(record) {
  try {
    await db.collection('mock_emails').add({
      ...record,
      created_at: admin.firestore.Timestamp.now()
    });
  } catch (err) {
    console.error('[MOCK MAIL] Failed to store simulated email:', err.message);
  }
}

/**
 * Send (or simulate) an email.
 *
 * @param {Object} opts
 * @param {string} opts.to            Recipient email
 * @param {string} opts.subject       Subject line
 * @param {string} opts.html          HTML body
 * @param {string} [opts.from]        From header (defaults to DineWaves support)
 * @param {string} [opts.bcc]         Optional BCC
 * @param {string} [opts.template]    Logical template key (e.g. 'trial_welcome')
 * @param {Object} [opts.meta]        Arbitrary metadata to store for inspection
 * @param {Array}  [opts.attachments] Nodemailer attachments (ignored in mock mode)
 * @returns {Promise<{ mocked: boolean, messageId?: string }>}
 */
async function sendEmail({ to, subject, html, from, bcc, template = null, meta = {}, attachments } = {}) {
  if (!to) {
    console.warn('[MAIL] sendEmail called without a recipient; skipping.');
    return { mocked: MOCK_EMAILS, skipped: true };
  }

  if (MOCK_EMAILS) {
    console.log(
      `\n📧 [SIMULATED EMAIL]` +
      `\n   To:       ${to}` +
      `\n   Subject:  ${subject}` +
      `\n   Template: ${template || '(none)'}` +
      (meta && Object.keys(meta).length ? `\n   Meta:     ${JSON.stringify(meta)}` : '') +
      `\n   (Body stored in mock_emails collection — no real email sent)\n`
    );
    await storeMockEmail({
      to,
      from: from || DEFAULT_FROM,
      bcc: bcc || null,
      subject,
      html,
      template,
      meta
    });
    return { mocked: true };
  }

  // Real send
  try {
    const info = await getTransporter().sendMail({
      from: from || DEFAULT_FROM,
      to,
      ...(bcc ? { bcc } : {}),
      subject,
      html,
      ...(attachments ? { attachments } : {})
    });
    return { mocked: false, messageId: info.messageId };
  } catch (err) {
    console.error(`[MAIL] Failed to send "${subject}" to ${to}:`, err.message);
    throw err;
  }
}

module.exports = {
  sendEmail,
  isMockEmail: () => MOCK_EMAILS,
  DEFAULT_FROM
};
