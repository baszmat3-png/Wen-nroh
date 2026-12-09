'use strict';

const express = require('express');
const { query } = require('../db');
const { requireAuth } = require('../auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT place_id FROM favorites f JOIN places p ON p.id = f.place_id
       WHERE f.user_id = $1 AND p.active AND p.status = 'approved' ORDER BY f.created_at DESC`,
      [req.user.id]
    );
    res.set('Cache-Control', 'no-store');
    res.json({ ids: rows.map((r) => r.place_id) });
  } catch (err) {
    next(err);
  }
});

router.put('/:placeId(\\d+)', async (req, res, next) => {
  try {
    const { rowCount } = await query(
      `INSERT INTO favorites (user_id, place_id)
       SELECT $1::uuid, id FROM places WHERE id = $2 AND active AND status = 'approved'
       ON CONFLICT DO NOTHING`,
      [req.user.id, req.params.placeId]
    );
    if (rowCount === 0) {
      const exists = await query('SELECT 1 FROM favorites WHERE user_id = $1 AND place_id = $2', [
        req.user.id,
        req.params.placeId,
      ]);
      if (!exists.rowCount) return res.status(404).json({ error: 'المكان غير موجود' });
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

router.delete('/:placeId(\\d+)', async (req, res, next) => {
  try {
    await query('DELETE FROM favorites WHERE user_id = $1 AND place_id = $2', [req.user.id, req.params.placeId]);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// دمج مفضلة الجهاز (قبل تسجيل الدخول) مع حساب المستخدم
router.post('/merge', async (req, res, next) => {
  try {
    const ids = Array.isArray(req.body?.ids)
      ? [...new Set(req.body.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 200)
      : [];
    if (ids.length) {
      await query(
        `INSERT INTO favorites (user_id, place_id)
         SELECT $1::uuid, id FROM places WHERE id = ANY($2::int[]) AND active AND status = 'approved'
         ON CONFLICT DO NOTHING`,
        [req.user.id, ids]
      );
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
