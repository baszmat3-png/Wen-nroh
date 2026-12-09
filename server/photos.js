'use strict';

// يجلب صورة حقيقية لكل مكان له wiki_title من ويكيبيديا (صور حرة الترخيص عادةً).
// يعمل في الخلفية بعد إقلاع الخادم، ولا يلمس الأماكن التي لها صورة. ما لا صورة له يعرض بديلاً محايداً
// بدلاً من صورة عامة لا تخصه. يتحقق من أن إحداثيات المقالة قريبة من المكان لتفادي صورة خاطئة.
const { query } = require('./db');

const UA = 'wain-nrooh/2.0 (https://wain-nrooh.onrender.com; hello@wainnrooh.com) iraq-tourism-guide';
const MAX_KM = 60;

function km(aLat, aLng, bLat, bLng) {
  const r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

// يختار حجماً مناسباً (640px) إن كانت الصورة الأصلية أكبر، وإلا الأصلية نفسها
function pickImage(j) {
  const t = j.thumbnail && j.thumbnail.source;
  const o = j.originalimage;
  if (o && o.source && o.width >= 640 && t && /\/\d+px-/.test(t)) return t.replace(/\/\d+px-/, '/640px-');
  if (o && o.source && o.width && o.width < 1600) return o.source;
  return t || '';
}

async function lookup(place) {
  const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(place.wiki_title)}`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) { console.warn(`[photos] ${place.wiki_title}: HTTP ${res.status}`); return null; }
  const j = await res.json();
  if (j.type !== 'standard') { console.warn(`[photos] ${place.wiki_title}: type ${j.type}`); return null; } // نتجنب صفحات التوضيح
  const src = pickImage(j);
  if (!src.startsWith('https://upload.wikimedia.org/')) { console.warn(`[photos] ${place.wiki_title}: no usable image`); return null; }
  if (j.coordinates && Number.isFinite(j.coordinates.lat)) {
    const d = km(place.lat, place.lng, j.coordinates.lat, j.coordinates.lon);
    if (d > MAX_KM) { console.warn(`[photos] ${place.wiki_title}: ${Math.round(d)}km away, rejected`); return null; }
  }
  const page = (j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page) || '';
  return { src, page };
}

async function run() {
  if (process.env.PHOTOS_AUTOFETCH === '0') return;
  try {
    const { rows } = await query("SELECT id, name, lat, lng, wiki_title FROM places WHERE wiki_title <> '' AND photo_url = '' ORDER BY id");
    let ok = 0;
    for (const p of rows) {
      try {
        const r = await lookup(p);
        if (r) {
          await query('UPDATE places SET photo_url = $1, photo_credit = $2, updated_at = now() WHERE id = $3', [r.src, r.page, p.id]);
          ok++;
        }
      } catch (e) {
        console.warn('[photos]', p.name, e.message);
      }
      await new Promise((s) => setTimeout(s, 600));
    }
    if (rows.length) console.log(`[photos] ${ok}/${rows.length} photos fetched`);
  } catch (e) {
    console.warn('[photos] skipped:', e.message);
  }
}

module.exports = { run, lookup };
