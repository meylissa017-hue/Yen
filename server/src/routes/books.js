const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const db = require('../db/database');
const { authRequired, adminRequired, optionalAuth } = require('../middleware/auth');

const router = express.Router();

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '../../uploads'));
const MAX_UPLOAD_MB = parseInt(process.env.MAX_UPLOAD_MB || '50', 10);

fs.mkdirSync(path.join(UPLOAD_DIR, 'books'), { recursive: true });
fs.mkdirSync(path.join(UPLOAD_DIR, 'covers'), { recursive: true });

const storage = multer.diskStorage({
  destination(req, file, cb) {
    const sub = file.fieldname === 'cover' ? 'covers' : 'books';
    cb(null, path.join(UPLOAD_DIR, sub));
  },
  filename(req, file, cb) {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}_${safe}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
  fileFilter(req, file, cb) {
    if (file.fieldname === 'cover') {
      if (!/^image\//.test(file.mimetype)) return cb(new Error('Cover must be an image'));
    } else if (file.fieldname === 'file') {
      const ok = ['application/pdf', 'application/epub+zip', 'application/octet-stream'];
      if (!ok.includes(file.mimetype) && !/\.(pdf|epub)$/i.test(file.originalname)) {
        return cb(new Error('File must be PDF or EPUB'));
      }
    }
    cb(null, true);
  },
});

router.get('/', optionalAuth, (req, res) => {
  const { q, category, page = 1, limit = 12, sort = 'newest' } = req.query;
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));
  const offset = (pageNum - 1) * limitNum;

  const where = [];
  const params = [];
  if (q) {
    where.push('(title LIKE ? OR author LIKE ? OR description LIKE ?)');
    const pat = `%${q}%`;
    params.push(pat, pat, pat);
  }
  if (category) {
    where.push('category = ?');
    params.push(category);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const orderMap = {
    newest: 'created_at DESC',
    oldest: 'created_at ASC',
    title: 'title ASC',
    popular: 'views DESC',
  };
  const orderSql = `ORDER BY ${orderMap[sort] || orderMap.newest}`;

  const totalRow = db.prepare(`SELECT COUNT(*) AS c FROM books ${whereSql}`).get(...params);
  const rows = db.prepare(
    `SELECT id, title, author, category, year, description, cover_path, file_type,
            total_copies, available_copies, views, created_at
     FROM books ${whereSql} ${orderSql} LIMIT ? OFFSET ?`
  ).all(...params, limitNum, offset);

  res.json({
    data: rows,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total: totalRow.c,
      pages: Math.ceil(totalRow.c / limitNum),
    },
  });
});

router.get('/categories', (req, res) => {
  const rows = db.prepare(
    `SELECT category, COUNT(*) AS count FROM books WHERE category IS NOT NULL AND category != ''
     GROUP BY category ORDER BY category ASC`
  ).all();
  res.json({ data: rows });
});

router.get('/:id', optionalAuth, (req, res) => {
  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
  if (!book) return res.status(404).json({ error: 'Book not found' });
  db.prepare('UPDATE books SET views = views + 1 WHERE id = ?').run(req.params.id);
  res.json({ data: book });
});

router.get('/:id/file', authRequired, (req, res) => {
  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
  if (!book || !book.file_path) return res.status(404).json({ error: 'File not found' });

  const fullPath = path.isAbsolute(book.file_path)
    ? book.file_path
    : path.join(UPLOAD_DIR, 'books', path.basename(book.file_path));
  if (!fs.existsSync(fullPath)) return res.status(404).json({ error: 'File missing on disk' });

  res.setHeader('Content-Type', book.file_type === 'epub' ? 'application/epub+zip' : 'application/pdf');
  res.sendFile(fullPath);
});

router.post(
  '/',
  authRequired,
  adminRequired,
  upload.fields([{ name: 'file', maxCount: 1 }, { name: 'cover', maxCount: 1 }]),
  (req, res) => {
    const { title, author, category, year, isbn, description, total_copies } = req.body;
    if (!title || !author) {
      return res.status(400).json({ error: 'title and author are required' });
    }
    const file = req.files?.file?.[0];
    const cover = req.files?.cover?.[0];

    const total = Math.max(1, parseInt(total_copies, 10) || 1);
    const fileType = file ? (/\.epub$/i.test(file.originalname) ? 'epub' : 'pdf') : 'pdf';

    const result = db.prepare(
      `INSERT INTO books (title, author, category, year, isbn, description,
                          cover_path, file_path, file_type, total_copies, available_copies)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      title.trim(),
      author.trim(),
      category || null,
      year ? parseInt(year, 10) : null,
      isbn || null,
      description || null,
      cover ? path.basename(cover.path) : null,
      file ? path.basename(file.path) : null,
      fileType,
      total,
      total
    );

    const book = db.prepare('SELECT * FROM books WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ data: book });
  }
);

router.put('/:id', authRequired, adminRequired, upload.fields([{ name: 'file', maxCount: 1 }, { name: 'cover', maxCount: 1 }]), (req, res) => {
  const existing = db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Book not found' });

  const { title, author, category, year, isbn, description, total_copies } = req.body;
  const file = req.files?.file?.[0];
  const cover = req.files?.cover?.[0];

  const newTotal = total_copies ? Math.max(1, parseInt(total_copies, 10)) : existing.total_copies;
  const diff = newTotal - existing.total_copies;
  const newAvailable = Math.max(0, existing.available_copies + diff);
  const fileType = file ? (/\.epub$/i.test(file.originalname) ? 'epub' : 'pdf') : existing.file_type;

  db.prepare(
    `UPDATE books SET
       title = ?, author = ?, category = ?, year = ?, isbn = ?, description = ?,
       cover_path = COALESCE(?, cover_path),
       file_path = COALESCE(?, file_path),
       file_type = ?,
       total_copies = ?, available_copies = ?,
       updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`
  ).run(
    title || existing.title,
    author || existing.author,
    category ?? existing.category,
    year ? parseInt(year, 10) : existing.year,
    isbn ?? existing.isbn,
    description ?? existing.description,
    cover ? path.basename(cover.path) : null,
    file ? path.basename(file.path) : null,
    fileType,
    newTotal,
    newAvailable,
    req.params.id
  );

  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
  res.json({ data: book });
});

router.delete('/:id', authRequired, adminRequired, (req, res) => {
  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
  if (!book) return res.status(404).json({ error: 'Book not found' });

  for (const rel of [book.cover_path && path.join(UPLOAD_DIR, 'covers', book.cover_path),
                     book.file_path && path.join(UPLOAD_DIR, 'books', book.file_path)]) {
    if (rel && fs.existsSync(rel)) {
      try { fs.unlinkSync(rel); } catch { /* ignore */ }
    }
  }
  db.prepare('DELETE FROM books WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

router.use((err, req, res, next) => {
  if (err) return res.status(400).json({ error: err.message || 'Upload error' });
  next();
});

module.exports = router;
