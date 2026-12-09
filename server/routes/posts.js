'use strict';

const express = require('express');
const { query } = require('../db');
const { optionalAuth, requireAuth } = require('../auth');
const { writer, userLimiter } = require('../guards');
const { POST_KINDS, clampInt, parsePost, parseComment } = require('../validate');

const router = express.Router();

async function ownedImage(userId, id) {
  if (!id) return null;
  const { rowCount } = await query('SELECT 1 FROM images WHERE id = $1 AND owner_id = $2', [id, userId]);
  return rowCount ? id : null;
}

const SELECT = `
  SELECT p.id, p.kind, p.title, p.body, p.image, p.created_at, p.author_id, u.name AS author,
    (SELECT count(*)::int FROM post_likes l WHERE l.post_id = p.id) AS likes,
    (SELECT count(*)::int FROM comments c WHERE c.post_id = p.id AND NOT c.hidden) AS comments,
    EXISTS (SELECT 1 FROM post_likes l WHERE l.post_id = p.id AND l.user_id = $1::uuid) AS liked
  FROM posts p JOIN users u ON u.id = p.author_id`;

router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const kind = POST_KINDS.includes(req.query.kind) ? req.query.kind : '';
    const limit = clampInt(req.query.limit, 20, 1, 30);
    const before = clampInt(req.query.before, 0, 0, 2_000_000_000);
    const params = [req.user?.id || null];
    const where = ['NOT p.hidden'];
    if (kind) { params.push(kind); where.push(`p.kind = $${params.length}`); }
    if (before) { params.push(before); where.push(`p.id < $${params.length}`); }
    params.push(limit);
    const { rows } = await query(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY p.id DESC LIMIT $${params.length}`, params);
    res.set('Cache-Control', 'no-store');
    res.json({ items: rows, next: rows.length === limit ? rows[rows.length - 1].id : null });
  } catch (err) {
    next(err);
  }
});

router.post('/', ...writer, userLimiter(10, 60 * 60 * 1000, 'نشرت منشورات كثيرة، حاول لاحقاً'), async (req, res, next) => {
  try {
    const { errors, value: v } = parsePost(req.body);
    if (errors.length) return res.status(400).json({ error: errors[0], errors });
    const image = await ownedImage(req.user.id, v.image);
    const ins = await query('INSERT INTO posts (author_id, kind, title, body, image) VALUES ($1,$2,$3,$4,$5) RETURNING id', [
      req.user.id, v.kind, v.title, v.text, image,
    ]);
    const { rows } = await query(`${SELECT} WHERE p.id = $2`, [req.user.id, ins.rows[0].id]);
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id(\\d+)', requireAuth, async (req, res, next) => {
  try {
    const { rowCount } = await query(
      "DELETE FROM posts WHERE id = $1 AND (author_id = $2::uuid OR $3::text = 'admin')",
      [req.params.id, req.user.id, req.user.role]
    );
    if (!rowCount) return res.status(404).json({ error: 'المنشور غير موجود' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

/* الإعجاب */
async function likeCount(postId) {
  return (await query('SELECT count(*)::int AS n FROM post_likes WHERE post_id = $1', [postId])).rows[0].n;
}

router.put('/:id(\\d+)/like', ...writer, userLimiter(120, 60 * 60 * 1000, 'عدد كبير من الإعجابات'), async (req, res, next) => {
  try {
    await query(
      'INSERT INTO post_likes (post_id, user_id) SELECT id, $2::uuid FROM posts WHERE id = $1 AND NOT hidden ON CONFLICT DO NOTHING',
      [req.params.id, req.user.id]
    );
    res.json({ likes: await likeCount(req.params.id), liked: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id(\\d+)/like', ...writer, async (req, res, next) => {
  try {
    await query('DELETE FROM post_likes WHERE post_id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    res.json({ likes: await likeCount(req.params.id), liked: false });
  } catch (err) {
    next(err);
  }
});

/* التعليقات */
router.get('/:id(\\d+)/comments', async (req, res, next) => {
  try {
    const limit = clampInt(req.query.limit, 50, 1, 100);
    const after = clampInt(req.query.after, 0, 0, 2_000_000_000);
    const { rows } = await query(
      `SELECT c.id, c.body, c.created_at, c.author_id, u.name AS author
       FROM comments c JOIN users u ON u.id = c.author_id
       WHERE c.post_id = $1 AND NOT c.hidden AND c.id > $2 ORDER BY c.id LIMIT $3`,
      [req.params.id, after, limit]
    );
    res.set('Cache-Control', 'no-store');
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/:id(\\d+)/comments', ...writer, userLimiter(40, 60 * 60 * 1000, 'علّقت كثيراً، حاول لاحقاً'), async (req, res, next) => {
  try {
    const text = parseComment(req.body);
    if (!text) return res.status(400).json({ error: 'اكتب تعليقاً' });
    const { rows } = await query(
      `INSERT INTO comments (post_id, author_id, body)
       SELECT id, $2::uuid, $3::text FROM posts WHERE id = $1 AND NOT hidden
       RETURNING id, body, created_at, author_id`,
      [req.params.id, req.user.id, text]
    );
    if (!rows.length) return res.status(404).json({ error: 'المنشور غير موجود' });
    const u = await query('SELECT name FROM users WHERE id = $1', [req.user.id]);
    res.status(201).json({ ...rows[0], author: u.rows[0].name });
  } catch (err) {
    next(err);
  }
});

router.delete('/comments/:id(\\d+)', requireAuth, async (req, res, next) => {
  try {
    const { rowCount } = await query(
      "DELETE FROM comments WHERE id = $1 AND (author_id = $2::uuid OR $3::text = 'admin')",
      [req.params.id, req.user.id, req.user.role]
    );
    if (!rowCount) return res.status(404).json({ error: 'التعليق غير موجود' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
