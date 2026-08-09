require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const fs = require('fs');

require('./db/database');
const campaignsRouter = require('./routes/campaigns');

const app = express();
const PORT = Number(process.env.PORT || 3050);

['data', 'uploads', 'output'].forEach((dir) => {
  fs.mkdirSync(path.join(__dirname, '..', dir), { recursive: true });
});

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, '../../public')));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'yen-sijil-email' });
});

app.use('/api/campaigns', campaignsRouter);

app.use((err, req, res, next) => {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({ error: err.message || 'Ralat pelayan' });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../../public/index.html'));
});

app.listen(PORT, () => {
  console.log(`Yen Sijil + Email Pukal berjalan di http://localhost:${PORT}`);
  console.log(`EMAIL_MODE=${process.env.EMAIL_MODE || 'dry-run'} CONCURRENCY=${process.env.EMAIL_CONCURRENCY || 10}`);
});
