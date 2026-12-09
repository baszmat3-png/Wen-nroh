'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { getPool, close } = require('./db');
const { config } = require('./config');

const DIR = path.join(__dirname, '..', 'migrations');
const LOCK_ID = 727301; // يمنع تشغيل الترحيل من أكثر من نسخة في نفس اللحظة

async function migrate() {
  const client = await getPool().connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
    if (config.dbSchema) await client.query(`CREATE SCHEMA IF NOT EXISTS ${config.dbSchema}`); // الاسم تم التحقق منه بنمط صارم في config
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())'
    );
    const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      if (done.has(file)) continue;
      const sql = fs.readFileSync(path.join(DIR, file), 'utf8');
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log('[migrate] applied', file);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`فشل الترحيل ${file}: ${err.message}`);
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => {});
    client.release();
  }
}

module.exports = { migrate };

if (require.main === module) {
  const { assertConfig } = require('./config');
  Promise.resolve()
    .then(assertConfig)
    .then(migrate)
    .then(() => console.log('[migrate] done'))
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    })
    .finally(close);
}
