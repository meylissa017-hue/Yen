const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const campaigns = require('../services/campaigns');
const { getMode, getConcurrency } = require('../services/mailer');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

router.get('/meta', (req, res) => {
  res.json({
    email_mode: getMode(),
    concurrency: getConcurrency(),
    note:
      '500 email dihantar sebagai satu kerja pukal dengan had concurrency (lalai 10). Ini lebih stabil berbanding 500 sambungan SMTP serentak.',
  });
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(campaigns.listCampaigns());
  })
);

router.get(
  '/jobs/:jobId',
  asyncHandler(async (req, res) => {
    const job = campaigns.getJob(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Kerja tidak dijumpai' });
    res.json(job);
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { event_name, event_date, title, organizer, email_subject, email_body } = req.body || {};
    if (!event_name || !event_date) {
      return res.status(400).json({ error: 'event_name dan event_date wajib diisi' });
    }
    const created = campaigns.createCampaign({
      event_name,
      event_date,
      title,
      organizer,
      email_subject,
      email_body,
    });
    res.status(201).json(created);
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const c = campaigns.getCampaign(req.params.id);
    if (!c) return res.status(404).json({ error: 'Tidak dijumpai' });
    res.json({
      ...c,
      recipients: campaigns.getRecipients(c.id),
      jobs: campaigns.listJobs(c.id),
      stats: campaigns.getStats(c.id),
    });
  })
);

router.post(
  '/:id/recipients',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Fail CSV diperlukan' });
    const result = campaigns.importRecipients(req.params.id, req.file.buffer);
    res.json(result);
  })
);

router.post(
  '/:id/generate',
  asyncHandler(async (req, res) => {
    const job = await campaigns.startGenerateJob(req.params.id);
    res.status(202).json(job);
  })
);

router.post(
  '/:id/send',
  asyncHandler(async (req, res) => {
    const job = await campaigns.startSendJob(req.params.id);
    res.status(202).json(job);
  })
);

router.get(
  '/:id/certificate/:recipientId',
  asyncHandler(async (req, res) => {
    const list = campaigns.getRecipients(req.params.id);
    const r = list.find((x) => String(x.id) === String(req.params.recipientId));
    if (!r || !r.cert_path || !fs.existsSync(r.cert_path)) {
      return res.status(404).json({ error: 'Sijil tidak dijumpai' });
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${path.basename(r.cert_path)}"`
    );
    fs.createReadStream(r.cert_path).pipe(res);
  })
);

module.exports = router;
