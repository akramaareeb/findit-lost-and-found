const nodemailer = require('nodemailer');
const env = require('../config/env');

function getTransporter() {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) return null;
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
}
async function sendEmail({ to, subject, text }) {
  if (env.BREVO_API_KEY && env.MAIL_FROM) {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'FindIt', email: env.MAIL_FROM },
        to: [{ email: to }],
        subject,
        textContent: text,
      }),
    });
    if (!response.ok) throw new Error(`Brevo email failed with status ${response.status}`);
    return { queued: true };
  }
  const transporter = getTransporter();
  if (!transporter) {
    console.warn('SMTP is not configured; email was not sent:', subject);
    return { queued: false, skipped: true };
  }
  return transporter.sendMail({ from: env.EMAIL_FROM, to, subject, text });
}
function queueEmail(task) {
  setImmediate(async () => {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        await task();
        return;
      } catch (error) {
        console.error(`Email delivery attempt ${attempt} failed:`, error.message);
        if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
      }
    }
  });
  return { queued: true };
}
async function sendPasswordResetEmail(user, token) {
  const url = `${env.clientUrls[0]}/reset-password/${token}`;
  return queueEmail(() => sendEmail({
    to: user.email,
    subject: 'Reset your FindIt password',
    text: `Reset your password using this link. It expires in 30 minutes: ${url}`,
  }));
}
async function sendVerificationEmail(user, token) {
  const url = `${env.clientUrls[0]}/verify-email/${token}`;
  return queueEmail(() => sendEmail({
    to: user.email,
    subject: 'Verify your FindIt email',
    text: `Verify your email using this link. It expires in 24 hours: ${url}`,
  }));
}
async function sendOtpEmail(email, otp) {
  return sendEmail({
    to: email,
    subject: 'Your FindIt verification code',
    text: `Your FindIt verification code is ${otp}. It expires in 10 minutes. Do not share it with anyone.`,
  });
}
module.exports = { sendEmail, sendPasswordResetEmail, sendVerificationEmail, sendOtpEmail };
