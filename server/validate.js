'use strict';

const TYPES = ['r', 'h', 'p', 'c', 'a'];
const IMAGES = ['sam', 'erb', 'mnt', 'food', 'rest', 'off', 'car', 'room', 'night'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function clampInt(v, def, min, max) {
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, n));
}

function parseRegister(body = {}) {
  const name = str(body.name, 80);
  const email = str(body.email, 254).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const errors = [];
  if (name.length < 2) errors.push('الاسم قصير جداً');
  if (!EMAIL_RE.test(email)) errors.push('البريد الإلكتروني غير صالح');
  if (password.length < 8 || password.length > 128) errors.push('كلمة المرور يجب أن تكون بين 8 و128 حرفاً');
  return { errors, value: { name, email, password } };
}

function parseLogin(body = {}) {
  return {
    email: str(body.email, 254).toLowerCase(),
    password: typeof body.password === 'string' ? body.password.slice(0, 128) : '',
  };
}

// partial=true للتعديل: الحقول الغائبة تُتجاهل
function parsePlace(body = {}, partial = false) {
  const out = {};
  const errors = [];
  const has = (k) => body[k] !== undefined;

  if (!partial || has('name')) {
    out.name = str(body.name, 120);
    if (out.name.length < 2) errors.push('اسم المكان مطلوب');
  }
  if (!partial || has('area')) {
    out.area = str(body.area, 120);
    if (!out.area) errors.push('المنطقة مطلوبة');
  }
  if (!partial || has('type')) {
    out.type = str(body.type, 1);
    if (!TYPES.includes(out.type)) errors.push('النوع غير صالح');
  }
  if (!partial || has('rating')) {
    out.rating = Number(body.rating ?? 0);
    if (!(out.rating >= 0 && out.rating <= 5)) errors.push('التقييم يجب أن يكون بين 0 و5');
    else out.rating = Math.round(out.rating * 10) / 10;
  }
  if (!partial || has('lat')) {
    out.lat = Number(body.lat);
    if (!(out.lat >= -90 && out.lat <= 90)) errors.push('خط العرض غير صالح');
  }
  if (!partial || has('lng')) {
    out.lng = Number(body.lng);
    if (!(out.lng >= -180 && out.lng <= 180)) errors.push('خط الطول غير صالح');
  }
  if (has('image')) {
    out.image = str(body.image, 20);
    if (!IMAGES.includes(out.image)) errors.push('الصورة غير صالحة');
  }
  if (has('featured')) out.featured = Boolean(body.featured);
  if (has('active')) out.active = Boolean(body.active);
  if (has('description')) out.description = str(body.description, 2000);
  if (has('phone')) out.phone = str(body.phone, 30);
  return { errors, value: out };
}

module.exports = { TYPES, IMAGES, clampInt, parseRegister, parseLogin, parsePlace };
