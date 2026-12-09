'use strict';

const express = require('express');
const { query } = require('../db');
const { clampInt } = require('../validate');

const router = express.Router();

const BASE = `o.id, o.place_id, p.name AS place_name, p.type AS place_type, o.title, o.details, o.price_text, o.valid_until
  FROM offers o JOIN places p ON p.id = o.place_id
  WHERE o.status = 'approved' AND p.active AND p.status = 'approved'
    AND (o.valid_until IS NULL OR o.valid_until >= current_date)`;

// أحدث العروض المعتمدة لكل الشركات والأماكن
router.get('/', async (req, res, next) => {
  try {
    const limit = clampInt(req.query.limit, 20, 1, 50);
    const { rows } = await query(`SELECT ${BASE} ORDER BY o.id DESC LIMIT $1`, [limit]);
    res.set('Cache-Control', 'public, max-age=30');
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

router.get('/place/:id(\\d+)', async (req, res, next) => {
  try {
    const { rows } = await query(`SELECT ${BASE} AND o.place_id = $1 ORDER BY o.id DESC LIMIT 50`, [req.params.id]);
    res.set('Cache-Control', 'public, max-age=30');
    res.json({ items: rows });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
