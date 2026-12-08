'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');
const { query } = require('../db');
const { hashPassword, verifyPassword, signToken, requireAuth } = require('../auth');
const { parseRegister, parseLogin } = require('../validate');

const router = express.Router();

// حماية من تخمين كلمات المرور وإنشاء حسابات وهمية
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'محاولات كثيرة، حاول لاحقاً' },
});

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const { errors, value } = parseRegister(req.body);
    if (errors.length) return res.status(400).json({ error: errors[0], errors });
    const hash = await hashPassword(value.password);
    const { rows } = await query(
      `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT (lower(email)) DO NOTHING
       RETURNING id, name, email, role`,
      [value.name, value.email, hash]
    );
    if (!rows.length) return res.status(409).json({ error: 'البريد الإلكتروني مسجّل مسبقاً' });
    res.status(201).json({ token: signToken(rows[0]), user: publicUser(rows[0]) });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const { email, password } = parseLogin(req.body);
    const { rows } = await query(
      'SELECT id, name, email, role, password_hash FROM users WHERE lower(email) = $1',
      [email]
    );
    const user = rows[0];
    const ok = user ? await verifyPassword(password, user.password_hash) : false;
    if (!ok) return res.status(401).json({ error: 'البريد أو كلمة المرور غير صحيحة' });
    res.json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await query('SELECT id, name, email, role FROM users WHERE id = $1', [req.user.id]);
    if (!rows.length) return res.status(401).json({ error: 'الحساب غير موجود' });
    res.json({ user: publicUser(rows[0]) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
