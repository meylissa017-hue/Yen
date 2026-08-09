#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { generateCertificate } = require('../server/src/services/certificate');

(async () => {
  const campaign = {
    id: 'test-campaign',
    organizer: 'Yen',
    event_name: 'Bengkel Uji Sijil',
    event_date: '2026-08-09',
    title: 'Sijil penyertaan',
  };
  const recipient = { id: 1, name: 'Aina Rahman' };
  const file = await generateCertificate(campaign, recipient);
  const size = fs.statSync(file).size;
  if (size < 1000) throw new Error('PDF terlalu kecil');
  console.log('OK sijil:', file, `(${size} bytes)`);
  // cleanup test folder optionally kept for inspection
  console.log('Folder:', path.dirname(file));
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
