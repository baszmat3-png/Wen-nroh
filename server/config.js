'use strict';

const isProd = process.env.NODE_ENV === 'production';

function num(name, def) {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : def;
}

function needsSsl(url) {
  try {
    const host = new URL(url).hostname;
    return host.includes('.') && host !== 'localhost' && host !== '127.0.0.1';
  } catch {
    return false;
  }
}

const config = {
  isProd,
  port: num('PORT', 3000),
  databaseUrl: process.env.DATABASE_URL || '',
  // SSL تلقائي: الرابط الداخلي في Render (اسم مضيف بلا نقطة) أو localhost بدون SSL، والخارجي بـ SSL.
  // يمكن فرضه بـ PGSSL=true أو تعطيله بـ PGSSL=false.
  pgSsl: process.env.PGSSL ? process.env.PGSSL === 'true' : needsSsl(process.env.DATABASE_URL),
  // مخطط منفصل داخل القاعدة (مفيد عند مشاركة قاعدة واحدة مع تطبيقات أخرى). اتركه فارغاً لاستخدام public.
  dbSchema: /^[a-z_][a-z0-9_]{0,40}$/.test(process.env.DB_SCHEMA || '') ? process.env.DB_SCHEMA : '',
  pgPoolMax: num('PG_POOL_MAX', 10),
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30d',
  // مفتاح Mapbox العام (pk.) يُسلَّم للواجهة عبر /api/config
  mapboxToken: process.env.MAPBOX_TOKEN || '',
  corsOrigins: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  workers: num('WEB_CONCURRENCY', 1),
  rateLimitPerMin: num('RATE_LIMIT_PER_MIN', 300),
  cacheTtlMs: num('CACHE_TTL_SECONDS', 30) * 1000,
  adminEmail: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || '',
};

function assertConfig() {
  const problems = [];
  if (!config.databaseUrl) problems.push('DATABASE_URL غير مضبوط');
  if (!config.jwtSecret) problems.push('JWT_SECRET غير مضبوط');
  else if (isProd && config.jwtSecret.length < 32) problems.push('JWT_SECRET يجب ألا يقل عن 32 حرفاً');
  if (problems.length) {
    throw new Error('إعدادات ناقصة: ' + problems.join('، '));
  }
}

module.exports = { config, assertConfig };
