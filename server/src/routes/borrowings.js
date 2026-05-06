const express = require('express');
const db = require('../db/database');
const { authRequired, adminRequired } = require('../middleware/auth');

const router = express.Router();

const DEFAULT_LOAN_DAYS = 14;

router.get('/me', authRequired, (req, res) => {
  const rows = db.prepare(
    `SELECT b.id, b.borrowed_at, b.due_at, b.returned_at, b.status,
            bk.id AS book_id, bk.title, bk.author, bk.cover_path, bk.file_type
     FROM borrowings b
     JOIN books bk ON bk.id = b.book_id
     WHERE b.user_id = ?
     ORDER BY b.borrowed_at DESC`
  ).all(req.user.id);
  res.json({ data: rows });
});

router.post('/', authRequired, (req, res) => {
  const { book_id, days } = req.body || {};
  if (!book_id) return res.status(400).json({ error: 'book_id is required' });

  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(book_id);
  if (!book) return res.status(404).json({ error: 'Book not found' });
  if (book.available_copies <= 0) {
    return res.status(409).json({ error: 'No copies available' });
  }

  const active = db.prepare(
    `SELECT id FROM borrowings WHERE user_id = ? AND book_id = ? AND status = 'active'`
  ).get(req.user.id, book_id);
  if (active) return res.status(409).json({ error: 'You already borrowed this book' });

  const loanDays = Math.min(60, Math.max(1, parseInt(days, 10) || DEFAULT_LOAN_DAYS));
  const dueAt = new Date(Date.now() + loanDays * 24 * 60 * 60 * 1000).toISOString();

  const tx = db.transaction(() => {
    db.prepare('UPDATE books SET available_copies = available_copies - 1 WHERE id = ?').run(book_id);
    return db.prepare(
      `INSERT INTO borrowings (user_id, book_id, due_at) VALUES (?, ?, ?)`
    ).run(req.user.id, book_id, dueAt);
  });
  const result = tx();

  const row = db.prepare('SELECT * FROM borrowings WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ data: row });
});

router.post('/:id/return', authRequired, (req, res) => {
  const row = db.prepare('SELECT * FROM borrowings WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Borrowing not found' });
  if (row.user_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (row.status !== 'active') {
    return res.status(409).json({ error: 'Already returned' });
  }

  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE borrowings SET status = 'returned', returned_at = CURRENT_TIMESTAMP WHERE id = ?`
    ).run(req.params.id);
    db.prepare('UPDATE books SET available_copies = available_copies + 1 WHERE id = ?').run(row.book_id);
  });
  tx();

  res.json({ ok: true });
});

router.get('/', authRequired, adminRequired, (req, res) => {
  const rows = db.prepare(
    `SELECT b.*, u.name AS user_name, u.email AS user_email,
            bk.title AS book_title, bk.author AS book_author
     FROM borrowings b
     JOIN users u ON u.id = b.user_id
     JOIN books bk ON bk.id = b.book_id
     ORDER BY b.borrowed_at DESC LIMIT 200`
  ).all();
  res.json({ data: rows });
});

module.exports = router;
