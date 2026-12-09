'use strict';

const express = require('express');
const { query } = require('../db');
const { requireAdmin } = require('../auth');
const { parsePlace, clampInt } = require('../validate');
const places = require('./places');

const router = express.Router();
router.use(requireAdmin);

const COLS = `id, name, area, type, rating::float8 AS rating, featured, image, images, lat, lng, description, phone,
  services, website, active, status, owner_id, reject_reason, created_at`;

const reason = (b) => (typeof b?.reason === 'string' ? b.reason.trim().slice(0, 300) : '');

/* الإحصائيات */
router.get('/stats', async (_req, res, next) => {
  try {
    const { rows } = await query(`
      SELECT
        (SELECT count(*)::int FROM users) AS users,
        (SELECT count(*)::int FROM places WHERE active AND status = 'approved') AS places,
        (SELECT count(*)::int FROM favorites) AS favorites,
        (SELECT count(*)::int FROM places WHERE active AND status = 'pending') AS pending_places,
        (SELECT count(*)::int FROM offers WHERE status = 'pending') AS pending_offers,
        (SELECT count(*)::int FROM posts WHERE NOT hidden) AS posts,
        (SELECT count(*)::int FROM comments WHERE NOT hidden) AS comments,
        (SELECT count(*)::int FROM users WHERE created_at > now() - interval '7 days') AS new_users`);
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

/* بيانات الرسوم: آخر 14 يوماً + توزيع الأنواع */
router.get('/overview', async (_req, res, next) => {
  try {
    const daily = (table, extra = '') =>
      query(`SELECT created_at::date AS day, count(*)::int AS n FROM ${table} WHERE created_at >= current_date - 13 ${extra} GROUP BY 1`);
    const [u, p, pl, t, recent] = await Promise.all([
      daily('users'),
      daily('posts'),
      daily('places', 'AND owner_id IS NOT NULL'),
      query("SELECT type, count(*)::int AS n FROM places WHERE active AND status = 'approved' GROUP BY type"),
      query(`SELECT 'place' AS kind, name AS title, created_at FROM places WHERE owner_id IS NOT NULL
             UNION ALL SELECT 'post', title, created_at FROM posts
             UNION ALL SELECT 'user', name, created_at FROM users
             ORDER BY created_at DESC LIMIT 12`),
    ]);
    const days = [];
    for (let i = 13; i >= 0; i--) days.push(new Date(Date.now() - i * 86400000).toISOString().slice(0, 10));
    const map = (r) => Object.fromEntries(r.rows.map((x) => [new Date(x.day).toISOString().slice(0, 10), x.n]));
    const [mu, mp, mpl] = [map(u), map(p), map(pl)];
    res.json({
      series: days.map((d) => ({ day: d, users: mu[d] || 0, posts: mp[d] || 0, places: mpl[d] || 0 })),
      by_type: t.rows,
      recent: recent.rows,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/offers', async (req, res, next) => {
  try {
    const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : '';
    const { rows } = await query(
      `SELECT o.id, o.place_id, pl.name AS place_name, o.title, o.details, o.price_text, o.valid_until, o.status, o.reject_reason, o.created_at, u.name AS owner_name
       FROM offers o JOIN places pl ON pl.id = o.place_id LEFT JOIN users u ON u.id = o.owner_id
       WHERE ($1 = '' OR o.status = $1) ORDER BY o.id DESC LIMIT 200`,
      [status]
    );
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

router.delete('/offers/:id(\\d+)', async (req, res, next) => {
  try {
    const { rowCount } = await query('DELETE FROM offers WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'العرض غير موجود' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

router.get('/posts/:id(\\d+)/comments', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT c.id, c.body, c.created_at, u.name AS author FROM comments c JOIN users u ON u.id = c.author_id
       WHERE c.post_id = $1 ORDER BY c.id LIMIT 200`,
      [req.params.id]
    );
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

router.delete('/comments/:id(\\d+)', async (req, res, next) => {
  try {
    const { rowCount } = await query('DELETE FROM comments WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'التعليق غير موجود' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

/* قائمة المراجعة: أماكن وشركات وعروض بانتظار الموافقة */
router.get('/review', async (_req, res, next) => {
  try {
    const [p, o] = await Promise.all([
      query(
        `SELECT p.id, p.name, p.area, p.type, p.image, p.images, p.lat, p.lng, p.description, p.phone,
           p.services, p.website, p.status, p.created_at,
           u.name AS owner_name, u.email AS owner_email
         FROM places p LEFT JOIN users u ON u.id = p.owner_id
         WHERE p.active AND p.status = 'pending' ORDER BY p.id LIMIT 100`
      ),
      query(
        `SELECT o.id, o.place_id, pl.name AS place_name, o.title, o.details, o.price_text, o.valid_until, o.created_at, u.name AS owner_name
         FROM offers o JOIN places pl ON pl.id = o.place_id LEFT JOIN users u ON u.id = o.owner_id
         WHERE o.status = 'pending' ORDER BY o.id LIMIT 100`
      ),
    ]);
    res.json({ places: p.rows, offers: o.rows });
  } catch (err) {
    next(err);
  }
});

async function setPlaceStatus(req, res, next, status) {
  try {
    const { rowCount } = await query(
      `UPDATE places SET status = $1, reject_reason = $2, updated_at = now() WHERE id = $3 AND active`,
      [status, status === 'rejected' ? reason(req.body) : '', req.params.id]
    );
    if (!rowCount) return res.status(404).json({ error: 'المكان غير موجود' });
    places.clearCache();
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
router.post('/places/:id(\\d+)/approve', (req, res, next) => setPlaceStatus(req, res, next, 'approved'));
router.post('/places/:id(\\d+)/reject', (req, res, next) => setPlaceStatus(req, res, next, 'rejected'));

async function setOfferStatus(req, res, next, status) {
  try {
    const { rowCount } = await query('UPDATE offers SET status = $1, reject_reason = $2 WHERE id = $3', [
      status, status === 'rejected' ? reason(req.body) : '', req.params.id,
    ]);
    if (!rowCount) return res.status(404).json({ error: 'العرض غير موجود' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
router.post('/offers/:id(\\d+)/approve', (req, res, next) => setOfferStatus(req, res, next, 'approved'));
router.post('/offers/:id(\\d+)/reject', (req, res, next) => setOfferStatus(req, res, next, 'rejected'));

/* إدارة الأماكن */
router.get('/places', async (req, res, next) => {
  try {
    const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const params = [];
    const where = ['TRUE'];
    if (status) { params.push(status); where.push(`status = $${params.length}`); }
    if (q) { params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`); where.push(`(name || ' ' || area) ILIKE $${params.length}`); }
    const { rows } = await query(`SELECT ${COLS} FROM places WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT 200`, params);
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/places', async (req, res, next) => {
  try {
    const { errors, value } = parsePlace(req.body, false);
    if (errors.length) return res.status(400).json({ error: errors[0], errors });
    const v = { image: 'sam', featured: false, active: true, description: '', phone: '', ...value };
    const { rows } = await query(
      `INSERT INTO places (name, area, type, rating, image, featured, active, lat, lng, description, phone)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING ${COLS}`,
      [v.name, v.area, v.type, v.rating, v.image, v.featured, v.active, v.lat, v.lng, v.description, v.phone]
    );
    places.clearCache();
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.put('/places/:id(\\d+)', async (req, res, next) => {
  try {
    const { errors, value } = parsePlace(req.body, true);
    if (errors.length) return res.status(400).json({ error: errors[0], errors });
    const keys = Object.keys(value);
    if (!keys.length) return res.status(400).json({ error: 'لا توجد حقول للتعديل' });
    // أسماء الأعمدة تأتي من parsePlace فقط (قائمة ثابتة) وليس من المستخدم مباشرة
    const sets = keys.map((k, i) => `${k} = $${i + 1}`);
    const params = [...keys.map((k) => value[k]), req.params.id];
    const { rows } = await query(
      `UPDATE places SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length} RETURNING ${COLS}`,
      params
    );
    if (!rows.length) return res.status(404).json({ error: 'المكان غير موجود' });
    places.clearCache();
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// حذف ناعم: يُخفي المكان بدل حذفه حتى لا تضيع المفضلات
router.delete('/places/:id(\\d+)', async (req, res, next) => {
  try {
    const { rowCount } = await query('UPDATE places SET active = false, updated_at = now() WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'المكان غير موجود' });
    places.clearCache();
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

/* المستخدمون */
router.get('/users', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const params = [];
    let where = '';
    if (q) { params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`); where = `WHERE name ILIKE $1 OR email ILIKE $1`; }
    const { rows } = await query(
      `SELECT id, name, email, role, banned, created_at FROM users ${where} ORDER BY created_at DESC LIMIT 200`,
      params
    );
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

router.put('/users/:id([0-9a-fA-F-]{36})', async (req, res, next) => {
  try {
    if (req.params.id === req.user.id) return res.status(400).json({ error: 'لا يمكنك تعديل حسابك' });
    const sets = [];
    const params = [];
    if (req.body?.role !== undefined) {
      if (!['user', 'admin'].includes(req.body.role)) return res.status(400).json({ error: 'دور غير صالح' });
      params.push(req.body.role); sets.push(`role = $${params.length}`);
    }
    if (req.body?.banned !== undefined) { params.push(Boolean(req.body.banned)); sets.push(`banned = $${params.length}`); }
    if (!sets.length) return res.status(400).json({ error: 'لا توجد حقول للتعديل' });
    params.push(req.params.id);
    const { rows } = await query(`UPDATE users SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id, name, email, role, banned`, params);
    if (!rows.length) return res.status(404).json({ error: 'المستخدم غير موجود' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

/* المنشورات والتعليقات */
router.get('/posts', async (req, res, next) => {
  try {
    const limit = clampInt(req.query.limit, 50, 1, 100);
    const { rows } = await query(
      `SELECT p.id, p.kind, p.title, p.body, p.hidden, p.created_at, u.name AS author,
         (SELECT count(*)::int FROM post_likes l WHERE l.post_id = p.id) AS likes,
         (SELECT count(*)::int FROM comments c WHERE c.post_id = p.id) AS comments
       FROM posts p JOIN users u ON u.id = p.author_id ORDER BY p.id DESC LIMIT $1`,
      [limit]
    );
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

router.put('/posts/:id(\\d+)', async (req, res, next) => {
  try {
    const { rowCount } = await query('UPDATE posts SET hidden = $1 WHERE id = $2', [Boolean(req.body?.hidden), req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'المنشور غير موجود' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

router.delete('/posts/:id(\\d+)', async (req, res, next) => {
  try {
    const { rowCount } = await query('DELETE FROM posts WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'المنشور غير موجود' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
