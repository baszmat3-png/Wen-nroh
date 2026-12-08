'use strict';

const express = require('express');
const { query } = require('../db');
const { requireAdmin } = require('../auth');
const { parsePlace } = require('../validate');
const places = require('./places');

const router = express.Router();
router.use(requireAdmin);

const COLS = `id, name, area, type, rating::float8 AS rating, featured, image, lat, lng, description, phone, active`;

router.get('/stats', async (_req, res, next) => {
  try {
    const [u, p, f] = await Promise.all([
      query('SELECT count(*)::int AS n FROM users'),
      query('SELECT count(*)::int AS n FROM places WHERE active'),
      query('SELECT count(*)::int AS n FROM favorites'),
    ]);
    res.json({ users: u.rows[0].n, places: p.rows[0].n, favorites: f.rows[0].n });
  } catch (err) {
    next(err);
  }
});

router.get('/places', async (_req, res, next) => {
  try {
    const { rows } = await query(`SELECT ${COLS} FROM places ORDER BY id DESC LIMIT 500`);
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

module.exports = router;
