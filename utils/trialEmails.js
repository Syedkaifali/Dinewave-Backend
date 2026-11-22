/**
 * Lifecycle email templates for the 14-day free trial.
 *
 * Each function returns { subject, html } and sends via the unified mailer
 * (simulated in local/mock mode). Keeping templates in one place makes the
 * copy easy to tweak and keeps the trial service / scheduler tidy.
 */

const { sendEmail } = require('./mailer');
const { TRIAL_ACTIVATION_AMOUNT_PAISE, TRIAL_LENGTH_DAYS } = require('./trialConfig');

const BRAND = '#1a3dbb';
const PORTAL_URL = 'https://www.dinewaves.com/portal';

const CURRENCY_SYMBOLS = { INR: '₹', USD: '$', AED: 'AED ', GBP: '£', EUR: '€', SGD: 'S$' };

function sym(currency) {
  return CURRENCY_SYMBOLS[currency] || '₹';
}

function rupees(paise) {
  return (Number(paise) / 100).toFixed(Number(paise) % 100 === 0 ? 0 : 2);
}

function fmtDate(d) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' });
}

/** Shared HTML shell so all trial emails look consistent. */
function shell(title, bodyHtml, ctaLabel = 'Open My Dashboard', ctaUrl = PORTAL_URL) {
  return `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 25px; border: 1px solid #eef2f6; border-radius: 12px; background:#fff; box-shadow: 0 4px 15px rgba(0,0,0,0.03);">
      <div style="text-align:center; margin-bottom:20px;">
        <h1 style="color:${BRAND}; margin:0; font-size:26px;">DineWaves</h1>
        <p style="color:#64748b; font-size:13px; margin:5px 0 0;">The Premium QR Menu Maker</p>
      </div>
      <hr style="border:0; border-top:1px solid #e2e8f0; margin:20px 0;">
      <h2 style="color:#0f172a; margin-top:0;">${title}</h2>
      ${bodyHtml}
      <div style="margin:30px 0; text-align:center;">
        <a href="${ctaUrl}" style="background:${BRAND}; color:#fff; padding:14px 30px; border-radius:8px; text-decoration:none; font-weight:bold; display:inline-block;">
          ${ctaLabel} →
        </a>
      </div>
      <hr style="border:0; border-top:1px solid #e2e8f0; margin:25px 0;">
      <div style="text-align:center; color:#94a3b8; font-size:12px; line-height:1.5;">
        <p style="margin:0 0 5px;">© ${new Date().getFullYear()} DineWaves. All rights reserved.</p>
        <p style="margin:0;">Questions? Just reply to this email.</p>
      </div>
    </div>`;
}

/** Trial started (₹1 activation confirmed). */
async function sendTrialWelcome(user, { restaurantName, trialEndDate, autopayEnabled, planLabel, currency } = {}) {
  const amount = `${sym(currency)}${rupees(TRIAL_ACTIVATION_AMOUNT_PAISE)}`;
  const autopayLine = autopayEnabled
    ? `<p style="color:#334155; line-height:1.6;">You've enabled <strong>autopay</strong>, so your <strong>${planLabel}</strong> plan will start automatically on <strong>${fmtDate(trialEndDate)}</strong> — no action needed. You can turn this off anytime.</p>`
    : `<p style="color:#334155; line-height:1.6;">Autopay is <strong>off</strong>. Your trial ends on <strong>${fmtDate(trialEndDate)}</strong> — subscribe before then to keep your menu live. We'll remind you.</p>`;
  const body = `
    <p style="color:#334155; line-height:1.6;">Your <strong>${TRIAL_LENGTH_DAYS}-day free trial</strong> for <strong>${restaurantName || 'your restaurant'}</strong> is now live! 🎉 Your ${amount} verification was received.</p>
    ${autopayLine}
    <div style="background:#f8fafc; border-left:4px solid ${BRAND}; padding:15px; border-radius:6px; margin:22px 0; color:#475569; line-height:1.6;">
      <strong>Make the most of your trial:</strong>
      <ul style="margin:10px 0 0; padding-left:20px;">
        <li>Upload your menu items and photos</li>
        <li>Customize your theme and brand colors</li>
        <li>Print your QR code and go live</li>
      </ul>
    </div>`;
  return sendEmail({
    to: user.email,
    template: 'trial_welcome',
    meta: { restaurantName, trialEndDate, autopayEnabled },
    subject: `Your ${TRIAL_LENGTH_DAYS}-day DineWaves trial is live 🎉`,
    html: shell(`Welcome, ${user.name}! Your trial has started`, body)
  });
}

/** Mid-trial value nudge (e.g., day 7). */
async function sendTrialMidway(user, { trialEndDate, daysRemaining } = {}) {
  const body = `
    <p style="color:#334155; line-height:1.6;">You're halfway through your DineWaves trial — <strong>${daysRemaining} days left</strong> (ends ${fmtDate(trialEndDate)}).</p>
    <p style="color:#334155; line-height:1.6;">Restaurants that upload their full menu and share their QR code see the biggest impact. Here's a quick checklist to get the most out of DineWaves before your trial ends.</p>`;
  return sendEmail({
    to: user.email,
    template: 'trial_midway',
    meta: { daysRemaining, trialEndDate },
    subject: `Halfway there — ${daysRemaining} days left in your DineWaves trial`,
    html: shell('Make the most of your trial', body, 'Finish Setting Up')
  });
}

/** Trial ending soon (e.g., day 11 / 13 / 14). */
async function sendTrialEndingSoon(user, { trialEndDate, daysRemaining, autopayEnabled, planLabel, planAmountPaise, currency } = {}) {
  const priceStr = planAmountPaise != null ? `${sym(currency)}${rupees(planAmountPaise)}` : `your ${planLabel} plan`;
  const dayWord = daysRemaining <= 1 ? 'tomorrow' : `in ${daysRemaining} days`;
  const body = autopayEnabled
    ? `<p style="color:#334155; line-height:1.6;">Your free trial ends <strong>${dayWord}</strong> (${fmtDate(trialEndDate)}). Because autopay is on, we'll charge <strong>${priceStr}</strong> for your <strong>${planLabel}</strong> plan and your service continues uninterrupted.</p>
       <p style="color:#64748b; line-height:1.6; font-size:14px;">Want to change your plan or turn off autopay? You can manage everything from your dashboard.</p>`
    : `<div style="background:#fff5f5; border:1px solid #fed7d7; padding:15px; border-radius:6px; color:#c53030; line-height:1.5;">
         <strong>Action needed:</strong> Your free trial ends <strong>${dayWord}</strong> (${fmtDate(trialEndDate)}). Subscribe now to keep your menu live — otherwise your QR menu will be paused.
       </div>`;
  return sendEmail({
    to: user.email,
    template: 'trial_ending_soon',
    meta: { daysRemaining, trialEndDate, autopayEnabled },
    subject: daysRemaining <= 1
      ? `Your DineWaves trial ends tomorrow`
      : `${daysRemaining} days left in your DineWaves trial`,
    html: shell(`Your trial ends ${dayWord}`, body, autopayEnabled ? 'Manage My Plan' : 'Subscribe Now')
  });
}

/** Conversion — first real (simulated) plan charge succeeded. */
async function sendTrialConverted(user, { planLabel, amountPaise, currency, subscriptionEndDate } = {}) {
  const amount = `${sym(currency)}${rupees(amountPaise)}`;
  const body = `
    <p style="color:#334155; line-height:1.6;">Thank you! Your <strong>${planLabel}</strong> plan is now active. We've charged <strong>${amount}</strong>.</p>
    <div style="background:#f8fafc; padding:18px; border-radius:8px; margin:22px 0;">
      <table style="width:100%; font-size:14px;">
        <tr><td style="color:#666; padding:4px 0;">Plan</td><td style="text-align:right; font-weight:bold;">${planLabel}</td></tr>
        <tr><td style="color:#666; padding:4px 0;">Amount</td><td style="text-align:right; font-weight:bold; color:${BRAND};">${amount}</td></tr>
        <tr><td style="color:#666; padding:4px 0;">Renews on</td><td style="text-align:right; font-weight:bold;">${fmtDate(subscriptionEndDate)}</td></tr>
      </table>
    </div>`;
  return sendEmail({
    to: user.email,
    template: 'trial_converted',
    meta: { planLabel, amountPaise, subscriptionEndDate },
    subject: `Payment received — you're all set on DineWaves 🎉`,
    html: shell('Your subscription is active', body)
  });
}

/** Trial expired (autopay was off and user didn't subscribe). */
async function sendTrialExpired(user, { restaurantName } = {}) {
  const body = `
    <div style="background:#fff5f5; border:1px solid #fed7d7; padding:15px; border-radius:6px; color:#c53030; line-height:1.5; margin-bottom:18px;">
      Your free trial has ended and your QR menu for <strong>${restaurantName || 'your restaurant'}</strong> is now paused.
    </div>
    <p style="color:#334155; line-height:1.6;">Good news: <strong>all your data is safe</strong>. Subscribe anytime to instantly restore your live menu and pick up right where you left off.</p>`;
  return sendEmail({
    to: user.email,
    template: 'trial_expired',
    meta: { restaurantName },
    subject: `Your DineWaves menu is paused — reactivate anytime`,
    html: shell('Your trial has ended', body, 'Reactivate My Menu')
  });
}

/** Trial/subscription canceled by the user. */
async function sendTrialCanceled(user, { restaurantName } = {}) {
  const body = `
    <p style="color:#334155; line-height:1.6;">We've canceled the trial for <strong>${restaurantName || 'your restaurant'}</strong> as requested. You won't be charged, and autopay is turned off.</p>
    <p style="color:#334155; line-height:1.6;">Changed your mind? You can restart anytime — your data stays safe with us.</p>`;
  return sendEmail({
    to: user.email,
    template: 'trial_canceled',
    meta: { restaurantName },
    subject: `Your DineWaves trial has been canceled`,
    html: shell('Trial canceled', body, 'Restart My Trial')
  });
}

module.exports = {
  sendTrialWelcome,
  sendTrialMidway,
  sendTrialEndingSoon,
  sendTrialConverted,
  sendTrialExpired,
  sendTrialCanceled
};
