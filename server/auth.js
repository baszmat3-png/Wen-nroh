'use strict';

const crypto = require('node:crypto');
const { promisify } = require('node:util');
const jwt = require('jsonwebtoken');
const { config } = require('./config');

const scrypt = promisify(crypto.scrypt);
const KEYLEN = 64;
const COST = { N: 16384, r: 8, p: 1 };

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, KEYLEN, COST);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const [scheme, saltHex, keyHex] = String(stored).split('$');
  if (scheme !== 'scrypt' || !saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const key = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length, COST);
  return crypto.timingSafeEqual(key, expected);
}

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
    algorithm: 'HS256',
  });
}

function readToken(req) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(h.slice(7), config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    return null;
  }
}

// يملأ req.user إن وُجد توكن صالح ولا يرفض الطلب
function optionalAuth(req, _res, next) {
  const p = readToken(req);
  if (p) req.user = { id: p.sub, role: p.role };
  next();
}

function requireAuth(req, res, next) {
  const p = readToken(req);
  if (!p) return res.status(401).json({ error: 'يلزم تسجيل الدخول' });
  req.user = { id: p.sub, role: p.role };
  next();
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'غير مصرّح' });
    next();
  });
}

module.exports = { hashPassword, verifyPassword, signToken, optionalAuth, requireAuth, requireAdmin };
