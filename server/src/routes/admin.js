const express = require('express');
const db = require('../db/database');
const { authRequired, adminRequired } = require('../middleware/auth');

const router = express.Router();

router.use(authRequired, adminRequired);

router.get('/stats', (req, res) => {
  const stats = {
    users: db.prepare('SELECT COUNT(*) AS c FROM users').get().c,
    books: db.prepare('SELECT COUNT(*) AS c FROM books').get().c,
    total_copies: db.prepare('SELECT COALESCE(SUM(total_copies),0) AS c FROM books').get().c,
    available_copies: db.prepare('SELECT COALESCE(SUM(available_copies),0) AS c FROM books').get().c,
    active_borrowings: db.prepare(`SELECT COUNT(*) AS c FROM borrowings WHERE status='active'`).get().c,
    overdue: db.prepare(
      `SELECT COUNT(*) AS c FROM borrowings WHERE status='active' AND datetime(due_at) < datetime('now')`
    ).get().c,
    total_views: db.prepare('SELECT COALESCE(SUM(views),0) AS c FROM books').get().c,
  };
  const popular = db.prepare(
    `SELECT id, title, author, views FROM books ORDER BY views DESC LIMIT 5`
  ).all();
  res.json({ stats, popular });
});

router.get('/users', (req, res) => {
  const rows = db.prepare(
    `SELECT u.id, u.name, u.email, u.role, u.created_at,
            (SELECT COUNT(*) FROM borrowings b WHERE b.user_id = u.id) AS borrow_count
     FROM users u ORDER BY u.created_at DESC`
  ).all();
  res.json({ data: rows });
});

router.put('/users/:id/role', (req, res) => {
  const { role } = req.body || {};
  if (!['user', 'admin'].includes(role)) {
    return res.status(400).json({ error: 'Invalid role' });
  }
  if (parseInt(req.params.id, 10) === req.user.id) {
    return res.status(400).json({ error: 'Cannot change your own role' });
  }
  const result = db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
});

router.delete('/users/:id', (req, res) => {
  if (parseInt(req.params.id, 10) === req.user.id) {
    return res.status(400).json({ error: 'Cannot delete yourself' });
  }
  const result = db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
});

module.exports = router;
