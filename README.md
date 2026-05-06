# E-Library

Sistem perpustakaan digital dan e-book lengkap dengan reader PDF online, peminjaman buku, manajemen pengguna, dan panel admin. Dibangun dengan Node.js + Express + SQLite + vanilla JavaScript (PDF.js untuk reader).

## Fitur

### Untuk Pengguna
- Registrasi & login (JWT)
- Telusuri katalog buku dengan pencarian, filter kategori, dan sorting
- Detail buku dengan sinopsis, cover, ketersediaan, dan metadata
- Pinjam buku digital (default 14 hari)
- Reader PDF online lengkap (zoom, navigasi halaman, fit-to-width, keyboard arrows)
- Halaman "Buku Saya" untuk melihat & mengembalikan pinjaman
- Tema terang & gelap

### Untuk Admin
- Dashboard statistik (pengguna, buku, peminjaman aktif, terlambat, total views, buku terpopuler)
- CRUD buku lengkap (tambah, edit, hapus) dengan upload cover & berkas PDF/EPUB
- Tabel daftar peminjaman semua pengguna
- Manajemen pengguna (ubah role, hapus akun)

> Pengguna pertama yang mendaftar otomatis menjadi admin.

## Stack

- **Backend**: Node.js 20+, Express 4, better-sqlite3, JWT, bcryptjs, Multer
- **Frontend**: Vanilla HTML5/CSS3/JavaScript (tanpa framework), PDF.js (CDN)
- **Database**: SQLite (file-based, auto-migrate saat startup)

## Struktur Proyek

```
.
├── package.json
├── .env.example
├── server/
│   ├── src/
│   │   ├── index.js            # Express app + static + SPA fallback
│   │   ├── db/database.js      # SQLite + migrations
│   │   ├── middleware/auth.js  # JWT auth + admin guard
│   │   └── routes/
│   │       ├── auth.js         # /api/auth/*
│   │       ├── books.js        # /api/books/* (+ upload, file stream)
│   │       ├── borrowings.js   # /api/borrowings/*
│   │       └── admin.js        # /api/admin/*
│   ├── data/                   # SQLite file (auto)
│   └── uploads/                # cover & ebook files
├── public/                     # Frontend SPA
│   ├── index.html
│   ├── css/style.css
│   └── js/{api,components,pages,admin,app}.js
└── scripts/seed.js             # Sample data + akun demo
```

## Cara Menjalankan

### 1. Prasyarat
- Node.js 20+ (`node -v`)
- npm 10+

### 2. Setup
```bash
git clone <repo-url>
cd elibrary
npm install
cp .env.example .env
# edit .env (minimal ganti JWT_SECRET)
```

### 3. Seed Data Sample (opsional)
```bash
npm run seed
```
Akun demo dibuat:
- Admin: `admin@elibrary.test` / `admin123`
- User : `user@elibrary.test`  / `user123`

> Catatan: 8 buku contoh diisi tanpa berkas PDF. Upload PDF dari panel admin untuk mengaktifkan reader.

### 4. Jalankan Server
```bash
npm start          # produksi
npm run dev        # auto-restart (Node --watch)
```
Buka http://localhost:3000

## Konfigurasi (.env)

| Variabel | Default | Keterangan |
|---|---|---|
| `PORT` | 3000 | Port HTTP |
| `JWT_SECRET` | dev-secret-change-me | Kunci penandatangan JWT (WAJIB diganti di produksi) |
| `JWT_EXPIRES_IN` | 7d | Masa berlaku token |
| `DB_PATH` | ./server/data/elibrary.db | Lokasi file SQLite |
| `UPLOAD_DIR` | ./server/uploads | Direktori upload |
| `MAX_UPLOAD_MB` | 50 | Batas ukuran upload |

## Ringkasan API

```
POST   /api/auth/register            { name, email, password }
POST   /api/auth/login               { email, password }
GET    /api/auth/me                  (Bearer)

GET    /api/books?q=&category=&sort=&page=&limit=
GET    /api/books/categories
GET    /api/books/:id
GET    /api/books/:id/file           (Bearer; stream PDF/EPUB)
POST   /api/books                    (admin; multipart: file, cover, fields)
PUT    /api/books/:id                (admin)
DELETE /api/books/:id                (admin)

GET    /api/borrowings/me            (Bearer)
POST   /api/borrowings               (Bearer) { book_id }
POST   /api/borrowings/:id/return    (Bearer)
GET    /api/borrowings               (admin)

GET    /api/admin/stats              (admin)
GET    /api/admin/users              (admin)
PUT    /api/admin/users/:id/role     (admin) { role }
DELETE /api/admin/users/:id          (admin)
```

## Catatan Keamanan

- Selalu set `JWT_SECRET` yang panjang dan random di produksi.
- Upload diverifikasi MIME-type & extension (PDF/EPUB untuk berkas, image/* untuk cover).
- Password di-hash dengan bcrypt (cost 10).
- Endpoint admin dilindungi dengan guard role.
- Untuk produksi, jalankan di belakang reverse proxy (Nginx/Caddy) dengan HTTPS.

## Lisensi

MIT
