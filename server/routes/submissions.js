'use strict';

const express = require('express');
const { query } = require('../db');
const { writer, userLimiter } = require('../guards');
const { parseSubmission, parseOffer, DEFAULT_IMAGE } = require('../validate');

const router = express.Router();

const COLS = `id, name, area, type, rating::float8 AS rating, image, images, lat, lng, description, phone,
  services, website, status, reject_reason, active, created_at`;

// يُبقي فقط الصور التي رفعها هذا المستخدم فعلاً
async function ownedImages(userId, ids) {
  if (!ids.length) return [];
  const { rows } = await query('SELECT id FROM images WHERE id = ANY($1::uuid[]) AND owner_id = $2', [ids, userId]);
  const ok = new Set(rows.map((r) => r.id));
  return ids.filter((i) => ok.has(i));
}

router.get('/places', ...writer, async (req, res, next) => {
  try {
    const { rows } = await query(`SELECT ${COLS} FROM places WHERE owner_id = $1 AND active ORDER BY id DESC LIMIT 100`, [req.user.id]);
    res.set('Cache-Control', 'no-store');
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/places', ...writer, userLimiter(10, 24 * 60 * 60 * 1000, 'وصلت للحد اليومي لإضافة الأماكن'), async (req, res, next) => {
  try {
    const { errors, value: v } = parseSubmission(req.body);
    if (errors.length) return res.status(400).json({ error: errors[0], errors });
    const pending = await query("SELECT count(*)::int AS n FROM places WHERE owner_id = $1 AND status = 'pending' AND active", [req.user.id]);
    if (pending.rows[0].n >= 10) return res.status(429).json({ error: 'لديك طلبات كثيرة قيد المراجعة، انتظر الموافقة عليها' });
    const images = await ownedImages(req.user.id, v.images);
    const { rows } = await query(
      `INSERT INTO places (name, area, type, rating, image, images, lat, lng, description, phone, services, website, status, owner_id)
       VALUES ($1,$2,$3,0,$4,$5,$6,$7,$8,$9,$10,$11,'pending',$12) RETURNING ${COLS}`,
      [v.name, v.area, v.type, DEFAULT_IMAGE[v.type], images, v.lat, v.lng, v.description, v.phone, v.services, v.website, req.user.id]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// تعديل مكان يملكه المستخدم: يعود للمراجعة من جديد
router.put('/places/:id(\\d+)', ...writer, async (req, res, next) => {
  try {
    const { errors, value: v } = parseSubmission(req.body);
    if (errors.length) return res.status(400).json({ error: errors[0], errors });
    const images = await ownedImages(req.user.id, v.images);
    const { rows } = await query(
      `UPDATE places SET name=$1, area=$2, type=$3, images=$4, lat=$5, lng=$6, description=$7, phone=$8,
         services=$9, website=$10, status='pending', reject_reason='', updated_at=now()
       WHERE id=$11 AND owner_id=$12 AND active RETURNING ${COLS}`,
      [v.name, v.area, v.type, images, v.lat, v.lng, v.description, v.phone, v.services, v.website, req.params.id, req.user.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'المكان غير موجود' });
    require('./places').clearCache();
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.delete('/places/:id(\\d+)', ...writer, async (req, res, next) => {
  try {
    const { rowCount } = await query('UPDATE places SET active = false, updated_at = now() WHERE id = $1 AND owner_id = $2', [req.params.id, req.user.id]);
    if (!rowCount) return res.status(404).json({ error: 'المكان غير موجود' });
    require('./places').clearCache();
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

/* العروض */
router.get('/offers', ...writer, async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT o.id, o.place_id, p.name AS place_name, o.title, o.details, o.price_text, o.valid_until, o.status, o.reject_reason
       FROM offers o JOIN places p ON p.id = o.place_id WHERE o.owner_id = $1 ORDER BY o.id DESC LIMIT 100`,
      [req.user.id]
    );
    res.set('Cache-Control', 'no-store');
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/places/:id(\\d+)/offers', ...writer, userLimiter(20, 24 * 60 * 60 * 1000, 'وصلت للحد اليومي لإضافة العروض'), async (req, res, next) => {
  try {
    const { errors, value: v } = parseOffer(req.body);
    if (errors.length) return res.status(400).json({ error: errors[0], errors });
    const own = await query("SELECT 1 FROM places WHERE id = $1 AND owner_id = $2 AND status = 'approved' AND active", [req.params.id, req.user.id]);
    if (!own.rowCount) return res.status(403).json({ error: 'يمكنك إضافة عروض لأماكنك المعتمدة فقط' });
    const { rows } = await query(
      `INSERT INTO offers (place_id, owner_id, title, details, price_text, valid_until)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, place_id, title, details, price_text, valid_until, status`,
      [req.params.id, req.user.id, v.title, v.details, v.price_text, v.valid_until]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.delete('/offers/:id(\\d+)', ...writer, async (req, res, next) => {
  try {
    const { rowCount } = await query('DELETE FROM offers WHERE id = $1 AND owner_id = $2', [req.params.id, req.user.id]);
    if (!rowCount) return res.status(404).json({ error: 'العرض غير موجود' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
