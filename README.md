# Yen · Sijil & Email Pukal

Sistem untuk **menjana sijil PDF** dan **menghantar sehingga 500+ email** dalam satu kerja pukal.

## Jawapan ringkas

**Ya, boleh.** Aliran yang disyorkan:

1. Cipta kempen (nama program, tarikh, template email)
2. Muat naik CSV penerima (`nama,email`)
3. Jana semua sijil PDF
4. Hantar email pukal dengan lampiran sijil

Untuk 500 email, sistem **tidak** membuka 500 sambungan SMTP sekali gus. Ia menggunakan **pool concurrency** (lalai 10 pekerja serentak) supaya penghantaran pantas tetapi stabil dan kurang terkena rate-limit.

## Ciri

- Jana sijil A4 landscape (PDF) automatik untuk setiap nama
- Import CSV sehingga 2000 penerima
- Email pukal + lampiran PDF
- Mod `dry-run` untuk uji tanpa hantar email sebenar
- Mod `smtp` untuk penghantaran sebenar
- Progress kerja (jana / hantar) dipaparkan secara langsung

## Stack

- Node.js + Express
- SQLite (`better-sqlite3`)
- PDFKit
- Nodemailer
- Frontend HTML/CSS/JS (BM)

## Setup

```bash
npm install
cp .env.example .env
npm start
```

Buka `http://localhost:3050`.

### CSV demo 500 penerima

```bash
npm run demo-csv
# hasil: samples/penerima-500.csv
```

### Ujian pantas

```bash
npm run test:cert
npm run test:queue
```

## Konfigurasi email

Dalam `.env`:

```env
EMAIL_MODE=dry-run          # atau smtp
EMAIL_CONCURRENCY=10        # disyorkan 5–20
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
SMTP_FROM="Yen Sijil <noreply@example.com>"
```

Placeholder email: `{{nama}}`, `{{event}}`, `{{tarikh}}`.
