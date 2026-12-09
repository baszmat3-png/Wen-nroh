'use strict';

const express = require('express');
const { query } = require('../db');
const { writer, userLimiter } = require('../guards');

const router = express.Router();
const UUID = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';

// نتحقق من البايتات الأولى لا من ترويسة الطلب فقط
function sniff(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

// الواجهة تصغّر الصورة قبل الرفع (JPEG حتى 1280px)، والحد هنا حماية للخادم والقاعدة
router.post(
  '/',
  ...writer,
  userLimiter(40, 60 * 60 * 1000, 'رفعت صوراً كثيرة، حاول لاحقاً'),
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '600kb' }),
  async (req, res, next) => {
    try {
      if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'صورة غير صالحة' });
      const mime = sniff(req.body);
      if (!mime) return res.status(400).json({ error: 'الصيغة المسموحة: JPEG أو PNG أو WebP' });
      const { rows } = await query('INSERT INTO images (owner_id, mime, data) VALUES ($1, $2, $3) RETURNING id', [
        req.user.id,
        mime,
        req.body,
      ]);
      res.status(201).json({ id: rows[0].id });
    } catch (err) {
      next(err);
    }
  }
);

router.get(`/:id(${UUID})`, async (req, res, next) => {
  try {
    const { rows } = await query('SELECT mime, data FROM images WHERE id = $1', [req.params.id.toLowerCase()]);
    if (!rows.length) return res.status(404).json({ error: 'الصورة غير موجودة' });
    res.set('Content-Type', rows[0].mime);
    res.set('Cache-Control', 'public, max-age=31536000, immutable'); // المعرّف فريد والمحتوى لا يتغير
    res.send(rows[0].data);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
