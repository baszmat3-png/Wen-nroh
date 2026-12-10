'use strict';

const { query, close } = require('./db');
const { config, assertConfig } = require('./config');
const { hashPassword } = require('./auth');
const { CATALOG, validateCatalog } = require('./data/iraq-catalog');

// type: r مطعم، h فندق، p مكان سياحي، c شركة سياحة، a شركة طيران
const PLACES = [
  ['ملوية سامراء', 'سامراء، المركز', 'p', 4.9, 'sam', true, 34.206, 43.88],
  ['فندق أربيل الدولي', 'أربيل، عنكاوا', 'h', 4.8, 'erb', true, 36.23, 43.99],
  ['مصيف شقلاوة', 'أربيل، شقلاوة', 'p', 4.8, 'mnt', true, 36.4, 44.32],
  ['مقهى الشابندر التجريبي', 'بغداد، المتنبي', 'r', 4.7, 'food', true, 33.34, 44.39],
  ['شلال گلي علي بگ', 'أربيل، رواندوز', 'p', 4.7, 'mnt', false, 36.63, 44.45],
  ['مصيف سرسنك', 'دهوك، العمادية', 'p', 4.6, 'mnt', false, 37.05, 43.35],
  ['مطعم بغداد', 'بغداد، الكرادة', 'r', 4.5, 'rest', true, 33.3, 44.43],
  ['شركة رحلات الرافدين (تجريبي)', 'بغداد، المنصور', 'c', 4.4, 'off', true, 33.32, 44.35],
  ['فندق دجلة', 'بغداد، الجادرية', 'h', 4.3, 'erb', false, 33.27, 44.38],
  ['مطعم النخيل', 'البصرة، العشار', 'r', 4.2, 'food', false, 30.51, 47.83],
  ['شركة سفريات الشمال (تجريبي)', 'السليمانية، سالم', 'c', 4.1, 'car', false, 35.56, 45.43],
  ['طيران تجريبي', 'بغداد، المطار', 'a', 4.0, 'off', false, 33.26, 44.23],
];

// استيراد الكتالوج: آمن للتكرار (ext_key فريد) ولا يلمس تعديلات المشرف على الصور والتقييم
async function seedCatalog() {
  const errors = validateCatalog();
  if (errors.length) throw new Error('الكتالوج غير صالح: ' + errors.join('; '));
  let added = 0;
  for (const p of CATALOG) {
    const r = await query(
      `INSERT INTO places (ext_key, name, area, type, rating, image, lat, lng, description, wiki_title, coord_approx)
       VALUES ($1,$2,$3,$4,0,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (ext_key) WHERE ext_key IS NOT NULL DO NOTHING`,
      [p.key, p.name, p.area, p.type, p.image || 'sam', p.lat, p.lng, p.desc, p.wiki, p.approx]
    );
    added += r.rowCount;
  }
  if (added) console.log(`[seed] catalog: added ${added} places`);
  for (const p of CATALOG) {
    if (p.wiki) await query("UPDATE places SET wiki_title = $1 WHERE ext_key = $2 AND photo_url = '' AND wiki_title <> $1", [p.wiki, p.key]);
    if (p.site) await query("UPDATE places SET website = $1 WHERE ext_key = $2 AND website = ''", [p.site, p.key]);
  }
  // الأماكن الأولية القديمة: نربط الصحيح منها بمقالة ويكيبيديا ليأخذ صورته الحقيقية
  for (const [name, wiki] of [['ملوية سامراء', 'Great_Mosque_of_Samarra'], ['مصيف شقلاوة', 'Shaqlawa']]) {
    await query("UPDATE places SET wiki_title = $2 WHERE ext_key IS NULL AND name = $1 AND wiki_title = ''", [name, wiki]);
  }
}

async function seed() {
  const { rows } = await query('SELECT count(*)::int AS n FROM places');
  if (rows[0].n === 0) {
    for (const [name, area, type, rating, image, featured, lat, lng] of PLACES) {
      await query(
        'INSERT INTO places (name, area, type, rating, image, featured, lat, lng) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
        [name, area, type, rating, image, featured, lat, lng]
      );
    }
    console.log(`[seed] inserted ${PLACES.length} places`);
  }

  await seedCatalog();

  if (config.adminEmail && config.adminPassword) {
    const hash = await hashPassword(config.adminPassword);
    await query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ('Admin', $1, $2, 'admin')
       ON CONFLICT (lower(email)) DO UPDATE SET role = 'admin'`,
      [config.adminEmail, hash]
    );
    console.log('[seed] admin user ensured:', config.adminEmail);
  }
}

module.exports = { seed, PLACES };

if (require.main === module) {
  Promise.resolve()
    .then(assertConfig)
    .then(seed)
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    })
    .finally(close);
}
