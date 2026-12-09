'use strict';

const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { config } = require('./config');
const { query } = require('./db');

function createApp() {
  const app = express();

  // خلف موازن Render: نثق بأول وسيط لقراءة IP الحقيقي (مهم لتحديد المعدّل)
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'script-src': ["'self'", 'https://api.mapbox.com'],
          'style-src': ["'self'", "'unsafe-inline'", 'https://api.mapbox.com', 'https://fonts.googleapis.com'],
          'font-src': ["'self'", 'https://fonts.gstatic.com'],
          'img-src': ["'self'", 'data:', 'blob:', 'https://*.mapbox.com', 'https://upload.wikimedia.org', 'https://thumb.wikimedia.org'],
          'connect-src': ["'self'", 'https://*.mapbox.com'],
          'worker-src': ["'self'", 'blob:'],
          'child-src': ["'self'", 'blob:'],
        },
      },
    })
  );
  app.use(compression());
  if (config.corsOrigins.length) {
    app.use('/api', cors({ origin: config.corsOrigins, maxAge: 600 }));
  }
  app.use(express.json({ limit: '50kb' }));

  app.use(
    '/api',
    rateLimit({
      windowMs: 60 * 1000,
      limit: config.rateLimitPerMin,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'طلبات كثيرة، حاول بعد قليل' },
    })
  );

  // فحص الصحة لـ Render: يتحقق من الاتصال بقاعدة البيانات
  app.get('/api/health', async (_req, res) => {
    try {
      await query('SELECT 1');
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  app.get('/api/config', (_req, res) => {
    res.set('Cache-Control', 'public, max-age=300');
    res.json({ mapboxToken: config.mapboxToken });
  });

  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/places', require('./routes/places'));
  app.use('/api/favorites', require('./routes/favorites'));
  app.use('/api/images', require('./routes/images'));
  app.use('/api/my', require('./routes/submissions'));
  app.use('/api/offers', require('./routes/offers'));
  app.use('/api/posts', require('./routes/posts'));
  app.use('/api/admin', require('./routes/admin'));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'غير موجود' }));

  const pub = path.join(__dirname, '..', 'public');
  app.use(
    express.static(pub, {
      etag: true,
      setHeaders(res, file) {
        if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
        else if (/\/img\//.test(file)) res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
        else res.setHeader('Cache-Control', 'public, max-age=3600');
      },
    })
  );

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON غير صالح' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'الطلب كبير جداً' });
    console.error('[error]', err);
    res.status(500).json({ error: 'خطأ في الخادم' });
  });

  return app;
}

module.exports = { createApp };
