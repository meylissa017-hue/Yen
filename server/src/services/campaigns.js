const { v4: uuidv4 } = require('uuid');
const { parse } = require('csv-parse/sync');
const db = require('../db/database');
const { generateAllCertificates } = require('./certificate');
const { sendOne, runWithConcurrency, getConcurrency, getMode } = require('./mailer');

const DEFAULT_SUBJECT = 'Sijil penyertaan: {{event}}';
const DEFAULT_BODY = `Assalamualaikum / Salam sejahtera {{nama}},

Syabas! Sijil untuk {{event}} ({{tarikh}}) dilampirkan bersama e-mel ini.

Terima kasih.
Pihak Penganjur`;

function createCampaign(input) {
  const id = uuidv4();
  db.prepare(
    `INSERT INTO campaigns
      (id, title, event_name, event_date, organizer, email_subject, email_body, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'draft')`
  ).run(
    id,
    input.title || 'Sijil penyertaan',
    input.event_name,
    input.event_date,
    input.organizer || 'Yen',
    input.email_subject || DEFAULT_SUBJECT,
    input.email_body || DEFAULT_BODY
  );
  return getCampaign(id);
}

function getCampaign(id) {
  return db.prepare('SELECT * FROM campaigns WHERE id = ?').get(id);
}

function listCampaigns() {
  return db
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(*) FROM recipients r WHERE r.campaign_id = c.id) AS recipient_count,
        (SELECT COUNT(*) FROM recipients r WHERE r.campaign_id = c.id AND r.email_status = 'sent') AS sent_count,
        (SELECT COUNT(*) FROM recipients r WHERE r.campaign_id = c.id AND r.email_status = 'failed') AS failed_count
       FROM campaigns c
       ORDER BY c.created_at DESC`
    )
    .all();
}

function parseRecipientsCsv(buffer) {
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const rows = parse(text, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  });

  const recipients = [];
  for (const row of rows) {
    const keys = Object.keys(row).reduce((acc, k) => {
      acc[k.toLowerCase()] = row[k];
      return acc;
    }, {});
    const name = keys.nama || keys.name || keys.participant || keys.nama_penuh;
    const email = keys.email || keys.e_mel || keys.emel || keys.mail;
    if (!name || !email) continue;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
    recipients.push({ name: String(name).trim(), email: String(email).trim().toLowerCase() });
  }
  return recipients;
}

function importRecipients(campaignId, buffer) {
  const campaign = getCampaign(campaignId);
  if (!campaign) throw Object.assign(new Error('Kempen tidak dijumpai'), { status: 404 });

  const parsed = parseRecipientsCsv(buffer);
  if (parsed.length === 0) {
    throw Object.assign(new Error('Tiada penerima sah dalam CSV. Guna lajur: nama,email'), {
      status: 400,
    });
  }
  if (parsed.length > 2000) {
    throw Object.assign(new Error('Maksimum 2000 penerima setiap kempen'), { status: 400 });
  }

  const del = db.prepare('DELETE FROM recipients WHERE campaign_id = ?');
  const insert = db.prepare(
    'INSERT INTO recipients (campaign_id, name, email) VALUES (?, ?, ?)'
  );

  const tx = db.transaction((list) => {
    del.run(campaignId);
    for (const r of list) insert.run(campaignId, r.name, r.email);
  });
  tx(parsed);

  db.prepare(`UPDATE campaigns SET status = 'ready' WHERE id = ?`).run(campaignId);
  return { imported: parsed.length };
}

function getRecipients(campaignId) {
  return db
    .prepare('SELECT * FROM recipients WHERE campaign_id = ? ORDER BY id ASC')
    .all(campaignId);
}

function getJob(jobId) {
  return db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId);
}

function listJobs(campaignId) {
  return db
    .prepare('SELECT * FROM jobs WHERE campaign_id = ? ORDER BY started_at DESC, id DESC')
    .all(campaignId);
}

function createJob(campaignId, type, total) {
  const id = uuidv4();
  db.prepare(
    `INSERT INTO jobs (id, campaign_id, type, status, total, done, failed, started_at)
     VALUES (?, ?, ?, 'running', ?, 0, 0, datetime('now'))`
  ).run(id, campaignId, type, total);
  return getJob(id);
}

function updateJob(id, patch) {
  const job = getJob(id);
  if (!job) return null;
  const next = { ...job, ...patch };
  db.prepare(
    `UPDATE jobs SET status=?, done=?, failed=?, message=?, finished_at=? WHERE id=?`
  ).run(
    next.status,
    next.done,
    next.failed,
    next.message || null,
    next.finished_at || null,
    id
  );
  return getJob(id);
}

async function startGenerateJob(campaignId) {
  const campaign = getCampaign(campaignId);
  if (!campaign) throw Object.assign(new Error('Kempen tidak dijumpai'), { status: 404 });
  const recipients = getRecipients(campaignId);
  if (!recipients.length) {
    throw Object.assign(new Error('Sila muat naik CSV penerima dahulu'), { status: 400 });
  }

  const running = db
    .prepare(`SELECT id FROM jobs WHERE campaign_id = ? AND status = 'running'`)
    .get(campaignId);
  if (running) {
    throw Object.assign(new Error('Ada kerja sedang berjalan untuk kempen ini'), { status: 409 });
  }

  const job = createJob(campaignId, 'generate', recipients.length);
  db.prepare(`UPDATE campaigns SET status = 'generating' WHERE id = ?`).run(campaignId);

  setImmediate(async () => {
    try {
      const results = await generateAllCertificates(campaign, recipients, (done, total) => {
        updateJob(job.id, { done, failed: 0, status: 'running' });
      });

      const upd = db.prepare('UPDATE recipients SET cert_path = ? WHERE id = ?');
      const tx = db.transaction((rows) => {
        for (const row of rows) upd.run(row.path, row.id);
      });
      tx(results);

      updateJob(job.id, {
        status: 'completed',
        done: results.length,
        failed: 0,
        finished_at: new Date().toISOString(),
        message: `${results.length} sijil dijana`,
      });
      db.prepare(`UPDATE campaigns SET status = 'generated' WHERE id = ?`).run(campaignId);
    } catch (err) {
      updateJob(job.id, {
        status: 'failed',
        finished_at: new Date().toISOString(),
        message: err.message || 'Gagal jana sijil',
      });
      db.prepare(`UPDATE campaigns SET status = 'ready' WHERE id = ?`).run(campaignId);
    }
  });

  return job;
}

async function startSendJob(campaignId) {
  const campaign = getCampaign(campaignId);
  if (!campaign) throw Object.assign(new Error('Kempen tidak dijumpai'), { status: 404 });

  const recipients = getRecipients(campaignId).filter((r) => r.cert_path);
  if (!recipients.length) {
    throw Object.assign(new Error('Jana sijil dahulu sebelum hantar email'), { status: 400 });
  }

  const running = db
    .prepare(`SELECT id FROM jobs WHERE campaign_id = ? AND status = 'running'`)
    .get(campaignId);
  if (running) {
    throw Object.assign(new Error('Ada kerja sedang berjalan untuk kempen ini'), { status: 409 });
  }

  const job = createJob(campaignId, 'send', recipients.length);
  db.prepare(`UPDATE campaigns SET status = 'sending' WHERE id = ?`).run(campaignId);

  const markSent = db.prepare(
    `UPDATE recipients SET email_status='sent', email_error=NULL, sent_at=datetime('now') WHERE id=?`
  );
  const markFail = db.prepare(
    `UPDATE recipients SET email_status='failed', email_error=? WHERE id=?`
  );

  setImmediate(async () => {
    try {
      const concurrency = getConcurrency();
      const { done, failed } = await runWithConcurrency(
        recipients,
        async (recipient) => {
          await sendOne({
            campaign,
            recipient,
            certPath: recipient.cert_path,
          });
          return recipient.id;
        },
        {
          concurrency,
          onItemDone: async ({ succeeded, failed: progressFailed, result, index }) => {
            const recipient = recipients[index];
            if (result.ok) markSent.run(recipient.id);
            else markFail.run(String(result.error?.message || result.error || 'error'), recipient.id);
            updateJob(job.id, {
              status: 'running',
              done: succeeded,
              failed: progressFailed,
              message: `Mod: ${getMode()} · concurrency ${concurrency}`,
            });
          },
        }
      );

      updateJob(job.id, {
        status: failed === recipients.length ? 'failed' : 'completed',
        done,
        failed,
        finished_at: new Date().toISOString(),
        message: `Selesai: ${done} berjaya, ${failed} gagal (mod ${getMode()}, concurrency ${concurrency})`,
      });
      db.prepare(`UPDATE campaigns SET status = 'sent' WHERE id = ?`).run(campaignId);
    } catch (err) {
      updateJob(job.id, {
        status: 'failed',
        finished_at: new Date().toISOString(),
        message: err.message || 'Gagal hantar email',
      });
      db.prepare(`UPDATE campaigns SET status = 'generated' WHERE id = ?`).run(campaignId);
    }
  });

  return { ...job, email_mode: getMode(), concurrency: getConcurrency() };
}

function getStats(campaignId) {
  const rows = db
    .prepare(
      `SELECT email_status AS status, COUNT(*) AS count
       FROM recipients WHERE campaign_id = ? GROUP BY email_status`
    )
    .all(campaignId);
  const certReady = db
    .prepare(
      `SELECT COUNT(*) AS c FROM recipients WHERE campaign_id = ? AND cert_path IS NOT NULL`
    )
    .get(campaignId).c;
  return { email: rows, certificates_ready: certReady };
}

module.exports = {
  createCampaign,
  getCampaign,
  listCampaigns,
  importRecipients,
  getRecipients,
  getJob,
  listJobs,
  startGenerateJob,
  startSendJob,
  getStats,
  DEFAULT_SUBJECT,
  DEFAULT_BODY,
};
