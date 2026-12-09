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

const API = 'https://en.wikipedia.org/w/api.php';
const FIELDS = 'action=query&format=json&prop=pageimages%7Ccoordinates%7Cpageprops&piprop=thumbnail&pithumbsize=640&ppprop=disambiguation&colimit=1';

async function call(qs) {
  const res = await fetch(`${API}?${FIELDS}&${qs}`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  return Object.values((j.query && j.query.pages) || {});
}

// نقبل الصفحة إن كانت مقالة (لا توضيح)، لها صورة حرة، وإحداثياتها (إن وُجدت) قرب المكان
function accept(pg, place, requireCoords) {
  const why = (m) => { console.warn(`[photos] ${place.wiki_title}: ${m}`); return null; };
  if (!pg) return why('no page');
  if (pg.missing !== undefined) return why('missing');
  if (pg.pageprops && pg.pageprops.disambiguation !== undefined) return why('disambiguation');
  const src = pg.thumbnail && pg.thumbnail.source;
  if (!src) return why(`no thumbnail (title: ${pg.title})`);
  if (!/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(src)) return why(`thumbnail host: ${src.slice(0, 60)}`);
  const c = pg.coordinates && pg.coordinates[0];
  if (c) {
    const d = km(place.lat, place.lng, c.lat, c.lon);
    if (d > MAX_KM) return why(`${Math.round(d)}km away (${pg.title})`);
  } else if (requireCoords) {
    return why('search hit without coordinates');
  }
  return { src, page: `https://en.wikipedia.org/wiki/${encodeURIComponent(pg.title.replace(/ /g, '_'))}` };
}

async function lookup(place) {
  // 1) العنوان المحدد (مع اتباع التحويلات)
  const direct = await call(`redirects=1&titles=${encodeURIComponent(place.wiki_title)}`);
  let r = accept(direct[0], place, false);
  if (r) return r;
  // 2) بحث احتياطي: لا نقبله إلا بإحداثيات قريبة من المكان حتى لا تُربط صورة خاطئة
  const found = await call(`generator=search&gsrlimit=3&gsrsearch=${encodeURIComponent(place.wiki_title.replace(/_/g, ' '))}`);
  for (const pg of found) {
    r = accept(pg, place, true);
    if (r) return r;
  }
  return null;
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
