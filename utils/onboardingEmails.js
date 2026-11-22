/**
 * Onboarding emails — one template, used by every signup door.
 *
 * Previously the welcome email lived inline inside routes/auth.js, so the
 * admin-created path (routes/admin.js) sent nothing at all: an owner onboarded
 * by the sales team received no credentials, no link, and no next step.
 *
 * The copy also adapts to how the account was created:
 *   • intent 'trial' → "activate your 14-day free trial"
 *   • intent 'buy'   → "complete payment to activate"
 *   • admin-created  → adds a note that DineWaves set the account up for them
 */

const { sendEmail } = require('./mailer');
const { TRIAL_LENGTH_DAYS, TRIAL_ACTIVATION_AMOUNT_PAISE } = require('./trialConfig');

const PORTAL_URL = process.env.PUBLIC_BASE_URL
  ? `${String(process.env.PUBLIC_BASE_URL).replace(/\/+$/, '')}/portal`
  : 'https://www.dinewaves.com/portal';

/** Escape untrusted values before interpolating into the HTML body. */
function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Strip CR/LF so a restaurant name can't inject SMTP headers. */
function subjectSafe(value, max = 120) {
  return String(value == null ? '' : value).replace(/[\r\n]+/g, ' ').slice(0, max);
}

function activationAmountLabel() {
  const rupees = TRIAL_ACTIVATION_AMOUNT_PAISE / 100;
  return '₹' + rupees.toLocaleString('en-IN', {
    minimumFractionDigits: rupees % 1 ? 2 : 0,
    maximumFractionDigits: 2
  });
}

/**
 * Send the post-signup welcome email.
 *
 * @param {object} user                   The newly created owner document.
 * @param {object} meta
 * @param {string} meta.restaurantName
 * @param {'trial'|'buy'} [meta.intent]
 * @param {boolean} [meta.createdByAdmin]
 */
async function sendWelcomeEmail(user, meta = {}) {
  const restaurantName = meta.restaurantName || 'your restaurant';
  const isBuy = meta.intent === 'buy';
  const createdByAdmin = meta.createdByAdmin === true;
  const ref = Date.now().toString(36).toUpperCase();

  const subject = isBuy
    ? `Welcome to DineWaves — activate ${subjectSafe(restaurantName)} 🍽️ [Ref: #${ref}]`
    : `Welcome to DineWaves! Start your ${TRIAL_LENGTH_DAYS}-day free trial 🍽️ [Ref: #${ref}]`;

  const ctaLabel = isBuy ? 'Complete Activation →' : 'Start My Free Trial →';

  const leadParagraph = isBuy
    ? `We're thrilled to welcome <strong>${esc(restaurantName)}</strong> to DineWaves! Your account is ready — just complete payment to activate your premium digital QR menu.`
    : `We're absolutely thrilled to welcome you and <strong>${esc(restaurantName)}</strong> to the DineWaves family! Your <strong>${TRIAL_LENGTH_DAYS}-day free trial</strong> is ready — activate it to launch a premium, interactive digital QR menu.`;

  const firstStep = isBuy
    ? 'Sign in and complete your plan payment to go live.'
    : `Activate your ${TRIAL_LENGTH_DAYS}-day free trial (a one-time ${activationAmountLabel()} card verification).`;

  const adminNote = createdByAdmin
    ? `<div style="background-color:#eff6ff;border:1px solid #bfdbfe;padding:14px 16px;border-radius:8px;margin:20px 0;color:#1e40af;font-size:14px;line-height:1.55;">
         <strong>Your account was set up for you by the DineWaves team.</strong><br>
         Sign in with this email address. If you don't have a password yet, use
         “Forgot password” on the portal or reply to this email and we'll help.
       </div>`
    : '';

  try {
    await sendEmail({
      to: user.email,
      bcc: 'connect@dinewaves.com',
      template: 'account_created',
      meta: { restaurantName, intent: meta.intent || 'trial', createdByAdmin },
      subject,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 25px; border: 1px solid #eef2f6; border-radius: 12px; background-color: #ffffff; box-shadow: 0 4px 15px rgba(0,0,0,0.03);">
          <div style="text-align: center; margin-bottom: 20px;">
            <h1 style="color: #a62900; font-family: 'Playfair Display', serif; margin: 0; font-size: 28px;">DineWaves</h1>
            <p style="color: #64748b; font-size: 14px; margin: 5px 0 0 0;">The Premium QR Menu Maker</p>
          </div>

          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;">

          <h2 style="color: #0f172a; margin-top: 0;">Welcome aboard, ${esc(user.name)}! 🎉</h2>
          <p style="color: #334155; line-height: 1.6;">${leadParagraph}</p>

          ${adminNote}

          <div style="background-color: #f8fafc; border-left: 4px solid #a62900; padding: 15px; border-radius: 6px; margin: 25px 0;">
            <p style="margin: 0; font-weight: bold; color: #1e293b;">Next Steps to Live Launch:</p>
            <ol style="margin: 10px 0 0 0; padding-left: 20px; color: #475569; line-height: 1.6;">
              <li>${esc(firstStep)}</li>
              <li>We've already pre-built a starter menu for you — just edit the items and prices.</li>
              <li>Upload your food photos, or a PDF menu if you prefer.</li>
              <li>Print your custom DineWaves QR code and place it on your tables!</li>
            </ol>
          </div>

          <div style="margin: 30px 0; text-align: center;">
            <a href="${PORTAL_URL}" style="background: #a62900; color: #ffffff; padding: 14px 30px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block; box-shadow: 0 4px 10px rgba(166, 41, 0, 0.2);">
              ${esc(ctaLabel)}
            </a>
          </div>

          <p style="color: #475569; line-height: 1.6;">If you have any questions, our concierge team is always here for you. Just reply to this email, or reach out directly at <a href="mailto:connect@dinewaves.com" style="color: #a62900; text-decoration: none; font-weight: 500;">connect@dinewaves.com</a>.</p>

          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 25px 0;">

          <div style="text-align: center; color: #94a3b8; font-size: 12px; line-height: 1.5;">
            <p style="margin: 0 0 5px 0;">© ${new Date().getFullYear()} DineWaves. All rights reserved.</p>
            <p style="margin: 0;">Crafting premium, interactive guest experiences worldwide.</p>
          </div>
        </div>
      `
    });
    console.log(`[ONBOARDING] Welcome email sent to ${user.email}`);
  } catch (err) {
    console.error('[ONBOARDING] Welcome email error:', err.message);
  }
}

module.exports = { sendWelcomeEmail };
