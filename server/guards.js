'use strict';

const rateLimit = require('express-rate-limit');
const { query } = require('./db');
const { requireAuth } = require('./auth');

// يمنع المستخدم الموقوف من الكتابة (فحص بسيط بالمفتاح الأساسي)
async function activeUser(req, res, next) {
  try {
    const { rows } = await query('SELECT banned FROM users WHERE id = $1', [req.user.id]);
    if (!rows.length) return res.status(401).json({ error: 'الحساب غير موجود' });
    if (rows[0].banned) return res.status(403).json({ error: 'حسابك موقوف' });
    next();
  } catch (err) {
    next(err);
  }
}

// يجب استخدامه بعد requireAuth: التحديد حسب المستخدم لا حسب IP
const userLimiter = (limit, windowMs, message) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user.id,
    message: { error: message },
  });

const writer = [requireAuth, activeUser];

module.exports = { writer, userLimiter, activeUser };
