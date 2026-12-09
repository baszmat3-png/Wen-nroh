'use strict';

const cluster = require('node:cluster');
const { config, assertConfig } = require('./config');

function startWorker() {
  const { createApp } = require('./app');
  const db = require('./db');
  const server = createApp().listen(config.port, () => {
    console.log(`[server] pid ${process.pid} listening on :${config.port}`);
  });
  // جلب صور الأماكن في الخلفية: مرة واحدة فقط (العملية الرئيسية أو العامل الأول)
  if (cluster.isPrimary || (cluster.worker && cluster.worker.id === 1)) {
    setTimeout(() => require('./photos').run().catch(() => {}), 3000).unref();
  }
  // أطول من مهلة موازن الحمل حتى لا تُقطع الاتصالات الخاملة مبكراً
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  let closing = false;
  const shutdown = (signal) => {
    if (closing) return;
    closing = true;
    console.log(`[server] ${signal} received, closing`);
    server.close(async () => {
      await db.close().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

async function main() {
  assertConfig();

  if (cluster.isPrimary) {
    // الترحيل والبيانات الأولية مرة واحدة قبل تشغيل العمّال
    const { migrate } = require('./migrate');
    const { seed } = require('./seed');
    const db = require('./db');
    await migrate();
    await seed();
    await db.close();

    if (config.workers <= 1) {
      startWorker();
      return;
    }
    console.log(`[cluster] starting ${config.workers} workers`);
    for (let i = 0; i < config.workers; i++) cluster.fork();
    let stopping = false;
    cluster.on('exit', (worker, code) => {
      if (stopping) return;
      console.error(`[cluster] worker ${worker.process.pid} exited (${code}), restarting`);
      cluster.fork();
    });
    const stop = (signal) => {
      stopping = true;
      for (const w of Object.values(cluster.workers)) w?.process.kill(signal);
    };
    process.on('SIGTERM', () => stop('SIGTERM'));
    process.on('SIGINT', () => stop('SIGINT'));
  } else {
    startWorker();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
