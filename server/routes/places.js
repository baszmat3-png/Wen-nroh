'use strict';

const express = require('express');
const { query } = require('../db');
const { config } = require('../config');
const { TtlCache } = require('../cache');
const { TYPES, clampInt } = require('../validate');

const router = express.Router();
const cache = new TtlCache(500);

const COLS = `id, name, area, type, rating::float8 AS rating, featured, image, images, lat, lng, description, phone, services, website, photo_url, photo_credit, coord_approx`;

// المسافة بالكيلومتر (هافرساين) داخل SQL
const distSql = (latP, lngP) =>
  `(6371 * acos(least(1, greatest(-1,
     sin(radians($${latP})) * sin(radians(lat)) +
     cos(radians($${latP})) * cos(radians(lat)) * cos(radians(lng - $${lngP}))))))`;

router.get('/', async (req, res, next) => {
  try {
    const type = TYPES.includes(req.query.type) ? req.query.type : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const sort = ['rating_desc', 'rating_asc', 'distance'].includes(req.query.sort) ? req.query.sort : 'rating_desc';
    const featured = req.query.featured === '1';
    const ids = typeof req.query.ids === 'string'
      ? [...new Set(req.query.ids.split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 100)
      : [];
    const limit = clampInt(req.query.limit, 50, 1, 100);
    const offset = clampInt(req.query.offset, 0, 0, 100000);
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const hasPos = req.query.lat !== undefined && Number.isFinite(lat) && Number.isFinite(lng) &&
      lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

    // نتائج الموقع الشخصي لا تُخزَّن مؤقتاً (تختلف لكل مستخدم)
    const cacheKey = hasPos ? null : JSON.stringify([type, q, sort, featured, limit, offset, ids]);
    if (cacheKey) {
      const hit = cache.get(cacheKey);
      if (hit) {
        res.set('Cache-Control', 'public, max-age=15');
        res.set('X-Cache', 'HIT');
        return res.json(hit);
      }
    }

    const where = ['active', "status = 'approved'"];
    const params = [];
    if (type) { params.push(type); where.push(`type = $${params.length}`); }
    if (featured) where.push('featured');
    if (ids.length) { params.push(ids); where.push(`id = ANY($${params.length}::int[])`); }
    if (q) {
      params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
      where.push(`(name || ' ' || area) ILIKE $${params.length}`);
    }
    const whereSql = where.join(' AND ');

    let select = COLS;
    let orderBy = 'rating DESC, id';
    const listParams = [...params];
    if (hasPos) {
      listParams.push(lat, lng);
      const d = distSql(listParams.length - 1, listParams.length);
      select += `, round(${d}::numeric, 1)::float8 AS distance`;
      if (sort === 'distance') orderBy = `${d}, id`;
    }
    if (sort === 'rating_asc') orderBy = 'rating ASC, id';
    listParams.push(limit, offset);

    const [list, count] = await Promise.all([
      query(
        `SELECT ${select} FROM places WHERE ${whereSql} ORDER BY ${orderBy} LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
        listParams
      ),
      query(`SELECT count(*)::int AS n FROM places WHERE ${whereSql}`, params),
    ]);

    const body = { items: list.rows, total: count.rows[0].n, limit, offset };
    if (cacheKey) {
      cache.set(cacheKey, body, config.cacheTtlMs);
      res.set('Cache-Control', 'public, max-age=15');
      res.set('X-Cache', 'MISS');
    }
    res.json(body);
  } catch (err) {
    next(err);
  }
});

router.get('/:id(\\d+)', async (req, res, next) => {
  try {
    const { rows } = await query(`SELECT ${COLS} FROM places WHERE id = $1 AND active AND status = 'approved'`, [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'المكان غير موجود' });
    res.set('Cache-Control', 'public, max-age=30');
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.clearCache = () => cache.clear();

module.exports = router;
