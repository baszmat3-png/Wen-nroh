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

// صورة المشاركة (og:image) من الموقع الرسمي. للأماكن المدرجة في الكتالوج فقط (ext_key) حتى لا يُطلب
// عنوان أدخله مستخدم (SSRF). نخزّن الرابط فقط (لا ننسخ الصورة) ونعرض رابط الموقع كمصدر.
function metaImage(html, base) {
  const head = html.slice(0, 200000);
  const tags = head.match(/<meta\b[^>]*>/gi) || [];
  for (const key of ['og:image:secure_url', 'og:image', 'twitter:image']) {
    for (const t of tags) {
      const name = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(t);
      if (!name || name[1].toLowerCase() !== key) continue;
      const c = /content\s*=\s*["']([^"']+)["']/i.exec(t);
      if (!c) continue;
      try {
        const u = new URL(c[1].replace(/&amp;/g, '&'), base);
        if (u.protocol === 'https:') return u.href;
      } catch { /* تجاهل */ }
    }
  }
  return '';
}

async function fromSite(place) {
  const res = await fetch(place.website, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; wain-nrooh-linkpreview/1.0)', Accept: 'text/html' },
    redirect: 'follow',
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) { console.warn(`[photos] site ${place.website}: HTTP ${res.status}`); return null; }
  const img = metaImage(await res.text(), res.url || place.website);
  if (!img) { console.warn(`[photos] site ${place.website}: no og:image`); return null; }
  // نتأكد أن الرابط صورة فعلاً
  const head = await fetch(img, { method: 'HEAD', signal: AbortSignal.timeout(8000), headers: { 'User-Agent': UA } }).catch(() => null);
  const type = head && head.headers.get('content-type');
  if (!head || !head.ok || !/^image\//i.test(type || '')) { console.warn(`[photos] site ${place.website}: og:image not an image (${head ? head.status : 'err'})`); return null; }
  return { src: img, page: place.website };
}

async function runSites() {
  const { rows } = await query("SELECT id, name, website FROM places WHERE ext_key IS NOT NULL AND website <> '' AND photo_url = '' ORDER BY id");
  let ok = 0;
  for (const p of rows) {
    try {
      const r = await fromSite(p);
      if (r) {
        await query('UPDATE places SET photo_url = $1, photo_credit = $2, updated_at = now() WHERE id = $3', [r.src, r.page, p.id]);
        ok++;
      }
    } catch (e) {
      console.warn('[photos] site', p.name, e.message);
    }
    await new Promise((s) => setTimeout(s, 800));
  }
  if (rows.length) console.log(`[photos] official sites: ${ok}/${rows.length}`);
}

// صور حرة (ويكيميديا كومنز) مأخوذة قرب إحداثيات المكان. فقط للأماكن ذات الإحداثيات الدقيقة (coord_approx = false)
// حتى لا تُنسب صورة جار إلى فندق أو مقهى إحداثياته تقريبية.
async function fromCommons(p) {
  const qs = `action=query&format=json&generator=geosearch&ggscoord=${p.lat}%7C${p.lng}&ggsradius=2000&ggsnamespace=6&ggslimit=15` +
    '&prop=imageinfo&iiprop=url%7Cmime%7Csize&iiurlwidth=640';
  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${qs}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const pages = Object.values(((await res.json()).query || {}).pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
  for (const pg of pages) {
    const ii = pg.imageinfo && pg.imageinfo[0];
    if (!ii || ii.mime !== 'image/jpeg' || !ii.thumburl || ii.width < 800) continue;
    return { src: ii.thumburl, page: ii.descriptionurl || 'https://commons.wikimedia.org/' };
  }
  return null;
}

async function runCommons() {
  const { rows } = await query("SELECT id, name, lat, lng FROM places WHERE ext_key IS NOT NULL AND photo_url = '' AND NOT coord_approx AND type IN ('p','a') ORDER BY id");
  let ok = 0;
  for (const p of rows) {
    try {
      const r = await fromCommons(p);
      if (r) {
        await query('UPDATE places SET photo_url = $1, photo_credit = $2, updated_at = now() WHERE id = $3', [r.src, r.page, p.id]);
        ok++;
        console.log(`[photos] commons ${p.name}: ${r.page}`);
      } else console.warn(`[photos] commons ${p.name}: nothing nearby`);
    } catch (e) {
      console.warn('[photos] commons', p.name, e.message);
    }
    await new Promise((s) => setTimeout(s, 600));
  }
  if (rows.length) console.log(`[photos] commons: ${ok}/${rows.length}`);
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
    await runSites();
    await runCommons();
  } catch (e) {
    console.warn('[photos] skipped:', e.message);
  }
}

module.exports = { run, lookup };
