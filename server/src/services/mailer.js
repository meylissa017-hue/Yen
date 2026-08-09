const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');

function getMode() {
  return (process.env.EMAIL_MODE || 'dry-run').toLowerCase();
}

function getConcurrency() {
  const n = Number(process.env.EMAIL_CONCURRENCY || 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 50) : 10;
}

function getBatchDelay() {
  const n = Number(process.env.EMAIL_BATCH_DELAY_MS || 200);
  return Number.isFinite(n) && n >= 0 ? n : 200;
}

let transporterPromise;

async function getTransporter() {
  if (getMode() === 'dry-run') return null;
  if (!transporterPromise) {
    transporterPromise = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE || 'false') === 'true',
      auth: process.env.SMTP_USER
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          }
        : undefined,
    });
  }
  return transporterPromise;
}

function renderBody(template, vars) {
  return String(template || '')
    .replaceAll('{{nama}}', vars.name || '')
    .replaceAll('{{event}}', vars.event || '')
    .replaceAll('{{tarikh}}', vars.date || '');
}

async function sendOne({ campaign, recipient, certPath }) {
  const subject = renderBody(campaign.email_subject, {
    name: recipient.name,
    event: campaign.event_name,
    date: campaign.event_date,
  });
  const text = renderBody(campaign.email_body, {
    name: recipient.name,
    event: campaign.event_name,
    date: campaign.event_date,
  });

  const attachments = [];
  if (certPath && fs.existsSync(certPath)) {
    attachments.push({
      filename: path.basename(certPath),
      path: certPath,
      contentType: 'application/pdf',
    });
  }

  if (getMode() === 'dry-run') {
    // Simulasi masa hantar sebenar (ringkas)
    await new Promise((r) => setTimeout(r, 15 + Math.floor(Math.random() * 40)));
    return {
      mode: 'dry-run',
      messageId: `dry-${recipient.id}-${Date.now()}`,
      to: recipient.email,
      subject,
    };
  }

  const transporter = await getTransporter();
  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: recipient.email,
    subject,
    text,
    attachments,
  });

  return {
    mode: 'smtp',
    messageId: info.messageId,
    to: recipient.email,
    subject,
  };
}

/**
 * Jalankan tugas dengan had concurrency (pool), sesuai untuk 500 email.
 * "Serentak" di sini = banyak pekerja aktif bersama, bukan 500 SMTP sekali gus.
 */
async function runWithConcurrency(items, worker, { concurrency, onItemDone } = {}) {
  const limit = concurrency || getConcurrency();
  let index = 0;
  let active = 0;
  let done = 0;
  let failed = 0;

  return new Promise((resolve) => {
    const results = new Array(items.length);

    const launch = () => {
      while (active < limit && index < items.length) {
        const current = index++;
        active++;
        Promise.resolve()
          .then(() => worker(items[current], current))
          .then((value) => {
            results[current] = { ok: true, value };
            done++;
          })
          .catch((err) => {
            results[current] = { ok: false, error: err };
            failed++;
          })
          .finally(async () => {
            active--;
            if (onItemDone) {
              try {
                await onItemDone({
                  index: current,
                  processed: done + failed,
                  succeeded: done,
                  total: items.length,
                  failed,
                  result: results[current],
                });
              } catch {
                /* ignore progress errors */
              }
            }
            if (done + failed === items.length) {
              resolve({ results, done, failed });
            } else {
              if (getBatchDelay() > 0 && active === 0) {
                await new Promise((r) => setTimeout(r, getBatchDelay()));
              }
              launch();
            }
          });
      }
    };

    if (items.length === 0) {
      resolve({ results: [], done: 0, failed: 0 });
      return;
    }
    launch();
  });
}

module.exports = {
  getMode,
  getConcurrency,
  sendOne,
  runWithConcurrency,
};
