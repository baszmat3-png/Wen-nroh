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
  if (has('services')) out.services = str(body.services, 2000);
  if (has('website')) out.website = cleanUrl(body.website);
  return { errors, value: out };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POST_KINDS = ['news', 'question', 'offer'];
// الصورة الافتراضية حسب النوع عندما لا يرفع المستخدم صوراً
const DEFAULT_IMAGE = { p: 'sam', h: 'erb', r: 'rest', c: 'off', a: 'off' };

const uuidList = (v, max) =>
  Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && UUID_RE.test(x)).map((x) => x.toLowerCase()))].slice(0, max) : [];

function cleanUrl(v) {
  const u = str(v, 200);
  if (!u) return '';
  try {
    const p = new URL(u);
    return p.protocol === 'https:' || p.protocol === 'http:' ? p.href : '';
  } catch {
    return '';
  }
}

// إضافة مكان/شركة من مستخدم (تذهب للمراجعة)
function parseSubmission(body = {}) {
  const errors = [];
  const v = {
    name: str(body.name, 120),
    area: str(body.area, 120),
    type: str(body.type, 1),
    description: str(body.description, 2000),
    phone: str(body.phone, 30),
    website: cleanUrl(body.website),
    services: str(body.services, 2000),
    lat: Number(body.lat),
    lng: Number(body.lng),
    images: uuidList(body.images, 5),
  };
  if (v.name.length < 2) errors.push('اسم المكان مطلوب');
  if (!v.area) errors.push('المنطقة مطلوبة');
  if (!TYPES.includes(v.type)) errors.push('النوع غير صالح');
  if (v.description.length < 10) errors.push('اكتب وصفاً لا يقل عن 10 أحرف');
  if (!Number.isFinite(v.lat) || !Number.isFinite(v.lng)) errors.push('حدّد موقع المكان على الخريطة');
  else if (v.lat < 28.9 || v.lat > 37.6 || v.lng < 38.6 || v.lng > 49.1) errors.push('الموقع يجب أن يكون داخل العراق');
  return { errors, value: v };
}

function parseOffer(body = {}) {
  const errors = [];
  const v = {
    title: str(body.title, 150),
    details: str(body.details, 1000),
    price_text: str(body.price_text, 60),
    valid_until: /^\d{4}-\d{2}-\d{2}$/.test(str(body.valid_until, 10)) ? str(body.valid_until, 10) : null,
  };
  if (v.title.length < 3) errors.push('عنوان العرض مطلوب');
  return { errors, value: v };
}

function parsePost(body = {}) {
  const errors = [];
  const v = {
    kind: str(body.kind, 10),
    title: str(body.title, 150),
    text: str(body.body, 3000),
    image: uuidList([body.image], 1)[0] || null,
  };
  if (!POST_KINDS.includes(v.kind)) errors.push('نوع المنشور غير صالح');
  if (v.title.length < 3) errors.push('العنوان مطلوب');
  if (v.text.length < 3) errors.push('اكتب نص المنشور');
  return { errors, value: v };
}

const parseComment = (body = {}) => str(body.body, 1000);

module.exports = {
  TYPES, IMAGES, POST_KINDS, DEFAULT_IMAGE, UUID_RE, clampInt,
  parseRegister, parseLogin, parsePlace, parseSubmission, parseOffer, parsePost, parseComment,
};
