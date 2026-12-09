'use strict';
// يجلب صورة لكل مكان له wiki_title من ويكيبيديا (صور حرة الترخيص عادةً) ويخزّن الرابط والنسبة.
// يحتاج وصولاً للإنترنت: node --env-file-if-exists=.env scripts/fetch-photos.js
// يتخطى الأماكن التي لها صورة، ويستخدم رابط الصفحة كنسبة (مؤلف الصورة وترخيصها فيها).
const { query, close } = require('../server/db');
const { assertConfig } = require('../server/config');

const UA = 'wain-nrooh/2.0 (tourism guide; contact: hello@wainnrooh.com)';

async function main() {
  assertConfig();
  const { rows } = await query("SELECT id, name, wiki_title FROM places WHERE wiki_title <> '' AND photo_url = '' ORDER BY id");
  let ok = 0;
  for (const r of rows) {
    try {
      const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(r.wiki_title)}`, { headers: { 'User-Agent': UA } });
      if (!res.ok) { console.warn('skip', r.name, res.status); continue; }
      const j = await res.json();
      const src = j.thumbnail && j.thumbnail.source;
      if (!src || !src.startsWith('https://upload.wikimedia.org/')) { console.warn('no photo', r.name); continue; }
      const page = (j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page) || `https://en.wikipedia.org/wiki/${encodeURIComponent(r.wiki_title)}`;
      await query('UPDATE places SET photo_url = $1, photo_credit = $2, updated_at = now() WHERE id = $3', [src, page, r.id]);
      ok++;
      console.log('ok', r.name);
    } catch (e) {
      console.warn('error', r.name, e.message);
    }
    await new Promise((s) => setTimeout(s, 250)); // لطف بالخادم
  }
  console.log(`done: ${ok}/${rows.length}`);
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(close);
