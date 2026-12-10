'use strict';

/* ───────── أدوات عامة ───────── */
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* التخزين غير متاح */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* تجاهل */ } },
};

const P = {
  home: 'M3 11l9-8 9 8M5 10v10h14V10',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
  pin: 'M12 22s7-6 7-12a7 7 0 10-14 0c0 6 7 12 7 12zM12 8v4M10 10h4',
  bag: 'M7 7h10v13H7zM10 7V3h4v4M10 11v5M14 11v5',
  heart: 'M12 21S3 15 3 8.5A4.7 4.7 0 0112 6a4.7 4.7 0 019 2.5C21 15 12 21 12 21z',
  gear: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4',
  bell: 'M6 16V10a6 6 0 0112 0v6l2 2H4zM10 21h4',
  back: 'M4 12h16M14 6l6 6-6 6',
  go: 'M15 6l-6 6 6 6',
  news: 'M4 5h13v14H4zM17 8h3v9a2 2 0 01-2 2M7 9h7M7 13h7',
  plus: 'M12 5v14M5 12h14',
  chat: 'M4 5h16v11H9l-5 4z',
  loc: 'M12 5a7 7 0 100 14 7 7 0 000-14zM12 11v2M12 1v4M12 19v4M1 12h4M19 12h4',
};
const ic = (n) => `<svg viewBox="0 0 24 24"><path d="${P[n]}"/></svg>`;
const T = {
  r: ['🍽️ مطعم', '#f59e0b'],
  h: ['🏨 فندق', '#60a5fa'],
  p: ['📍 مكان سياحي', '#2563eb'],
  c: ['✈️ شركة سياحة', '#1d4ed8'],
  a: ['🛫 شركة طيران', '#1d4ed8'],
};
const IMG_OPTS = [['sam', 'آثار'], ['erb', 'فندق'], ['mnt', 'طبيعة'], ['food', 'مقهى'], ['rest', 'مطعم'], ['off', 'شركة'], ['car', 'سفريات'], ['room', 'غرفة'], ['night', 'ليلي']].map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
// صورة الغلاف: أول صورة مرفوعة، وإلا الصورة الافتراضية للنوع
// صورة حقيقية فقط (مرفوعة أو من ويكيبيديا)؛ وإلا بديل محايد حسب النوع بدل صورة عامة لا تخص المكان
const REAL = (x) => (x.images && x.images.length ? `/api/images/${esc(x.images[0])}` : /^https:\/\//.test(x.photo_url || '') ? esc(x.photo_url) : '');
const PH = { r: ['🍽️', '#f59e0b,#b45309'], h: ['🏨', '#60a5fa,#1d4ed8'], p: ['📍', '#34d399,#047857'], c: ['🧭', '#a78bfa,#6d28d9'], a: ['✈️', '#38bdf8,#0369a1'] };
const ph = (t) => `<div class="ph" style="background:linear-gradient(135deg,${(PH[t] || PH.p)[1]})"><span>${(PH[t] || PH.p)[0]}</span></div>`;
const img = (x) => REAL(x) || `/img/${esc(x.image)}.jpg`;
// إن فشلت صورة خارجية نبدلها بالبديل المحايد
document.addEventListener('error', (e) => { const t = e.target; if (t.tagName === 'IMG' && t.dataset.t) t.outerHTML = ph(t.dataset.t); }, true);
const imgUrl = (id) => `/api/images/${esc(id)}`;
// نقاط التوسعة (تستخدمها news.js و submit.js و admin.js)
const ACT = {}; // data-act="name"  ->  دالة (العنصر، الحدث)
const FORM = {}; // data-form="name" ->  دالة (النموذج، البيانات)
const AFTER = []; // تُستدعى بعد كل رسم للصفحة
const ago = (d) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(d)) / 60000));
  if (m < 1) return 'الآن';
  if (m < 60) return `منذ ${m} د`;
  if (m < 1440) return `منذ ${Math.round(m / 60)} س`;
  return `منذ ${Math.round(m / 1440)} يوم`;
};

/* ───────── الحالة ───────── */
const S = {
  user: store.get('user'),
  token: store.get('token'),
  fav: store.get('fav') || [], // معرّفات المفضلة
  cat: '', q: '', asc: false,
  me: null, msg: '', slide: 0,
  mapboxToken: '',
  maps: [],
};

/* ───────── الاتصال بالخادم ───────── */
async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && S.token) headers.Authorization = `Bearer ${S.token}`;
  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('تعذّر الاتصال بالخادم. تحقق من الإنترنت.');
  }
  if (res.status === 401 && S.token && auth) {
    logoutLocal(); // انتهت صلاحية الجلسة
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'حدث خطأ غير متوقع');
  return data;
}

const placesUrl = (o = {}) => {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== '' && v !== undefined && v !== null && v !== false) u.set(k, v === true ? '1' : v);
  if (S.me && !u.has('lat')) { u.set('lat', S.me[0]); u.set('lng', S.me[1]); }
  return `/places?${u}`;
};

/* ───────── الجلسة والمفضلة ───────── */
function saveSession(token, user) {
  S.token = token; S.user = user;
  store.set('token', token); store.set('user', user);
}
function logoutLocal() {
  S.token = null; S.user = null;
  store.del('token'); store.del('user');
}
async function syncFavorites() {
  if (!S.token) return;
  try {
    await api('/favorites/merge', { method: 'POST', body: { ids: S.fav } });
    S.fav = (await api('/favorites')).ids;
    store.set('fav', S.fav);
  } catch { /* نبقي المفضلة المحلية */ }
}
async function toggleFav(id) {
  const on = S.fav.includes(id);
  S.fav = on ? S.fav.filter((i) => i !== id) : [...S.fav, id];
  store.set('fav', S.fav);
  if (S.token) {
    try { await api(`/favorites/${id}`, { method: on ? 'DELETE' : 'PUT' }); } catch { /* تتزامن عند الدخول التالي */ }
  }
}

/* ───────── قوالب العرض ───────── */
const dist = (x) => (x.distance != null ? `${Math.round(x.distance)} كم` : 'فعّل موقعك');
const heart = (x) => `<button class="fav ${S.fav.includes(x.id) ? 'on' : ''}" data-fav="${x.id}" aria-label="المفضلة">${ic('heart')}</button>`;
const card = (x, v) => `<article class="${v ? 'v' : 'l'}" data-open="${x.id}"><div class="pic">${REAL(x) ? `<img src="${REAL(x)}" data-t="${esc(x.type)}" alt="${esc(x.name)}" loading="lazy">` : ph(x.type)}${heart(x)}<span class="badge" style="background:${T[x.type][1]}">${T[x.type][0]}</span>${x.featured ? '<span class="feat">✨ مميز</span>' : ''}</div><div class="in"><h3>${esc(x.name)}</h3><div class="mu">📍 ${esc(x.area)}</div>${x.type === 'c' ? '<small class="mu">رحلات داخلية • رحلات خارجية</small>' : ''}<div class="meta"><span><span class="star">★</span> ${x.rating > 0 ? x.rating : 'جديد'}</span><span>${dist(x)}</span><b>مفتوح</b></div></div></article>`;
const sec = (t, s, l, h = 'places') => `<div class="sec row sp"><div><h2>${t}</h2><div class="mu">${s}</div></div><a href="#${h}">عرض الكل</a></div>` + (l ? `<div class="scroll">${l.map((x) => card(x, 1)).join('')}</div>` : '');
const offersSec = (l) => (l.length ? `<div class="sec row sp"><div><h2>عروض الشركات</h2><div class="mu">أحدث العروض المعتمدة</div></div><a href="#news">الأخبار</a></div><div class="scroll">${l.map((o) => `<a class="offer" href="#place-${o.place_id}"><b>${esc(o.title)}</b><span class="mu">${esc(o.place_name)}</span>${o.price_text ? `<em>${esc(o.price_text)}</em>` : ''}</a>`).join('')}</div>` : '');
const empty = (i, t, p, b) => `<div class="empty"><div class="round">${ic(i)}</div><h2>${t}</h2><p class="mu">${p}</p>${b}</div>`;
const bar = (t, b) => `<div class="top row">${b ? `<a href="#${b}" aria-label="رجوع">${ic('back')}</a>` : ''}${t}</div>`;
const errBox = (m) => `<div class="empty"><p class="mu">${esc(m)}</p><button class="btn" data-retry>إعادة المحاولة</button></div>`;
const chips = () => `<div class="scroll">${[['', '▦ الكل'], ...Object.entries(T).map(([k, v]) => [k, v[0]])].map(([k, v]) => `<button class="chip ${S.cat === k ? 'on' : ''}" data-cat="${k}">${v}</button>`).join('')}</div>`;
const locBtn = `<button class="out" data-loc>${ic('loc')} استخدام موقعي الحالي</button>`;
const item = (i, t, s, h) => `<a class="it" href="#${h}">${i}<div>${t}${s ? `<div class="mu">${s}</div>` : ''}</div>${ic('go')}</a>`;
const logo = (s) => `<img class="logo" src="/img/logo.jpg" width="${s}" height="${s}" alt="سياحي">`;
const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches; };

// خريطة بديلة بدون Mapbox: دبابيس على مربع تقريبي للعراق
const pinMap = (l) => `<div class="map" data-map>${l.map((x) => `<button data-open="${x.id}" style="left:${Math.min(92, Math.max(2, ((x.lng - 42.8) / 5.5) * 88))}%;top:${Math.min(88, Math.max(2, ((37.3 - x.lat) / 7) * 90))}%">📍<span>${esc(x.area.split('،')[0] === 'بغداد' ? '' : x.area.split('،')[0])}</span></button>`).join('')}</div>`;

/* ───────── الصفحات (كل صفحة async وتُرجع HTML) ───────── */
const V = {
  async home() {
    const [feat, top, comp, near] = await Promise.all([
      api(placesUrl({ featured: true, type: S.cat, limit: 6 }), { auth: false }),
      api(placesUrl({ type: S.cat, limit: 6 }), { auth: false }),
      api(placesUrl({ type: 'c', limit: 6 }), { auth: false }),
      S.me ? api(placesUrl({ sort: 'distance', limit: 5 }), { auth: false }) : null,
    ]);
    const mapItems = (await api(placesUrl({ limit: 100 }), { auth: false })).items;
    const offers = (await api('/offers?limit=6', { auth: false }).catch(() => ({ items: [] }))).items;
    return `<header class="h"><div class="row"><img src="/img/logo.jpg" width="44" height="44" style="border-radius:12px" alt=""><span class="mu" style="flex:1">${S.user ? `أهلاً ${esc(S.user.name)} 👋` : 'أهلاً بك 👋'}</span><button class="round" data-bell aria-label="الإشعارات">${ic('bell')}</button></div><h1 style="margin-top:16px">وين نروح؟</h1><div class="mu">اكتشف أفضل الأماكن القريبة منك</div><a class="search" href="#places">${ic('search')} ابحث عن مكان، مطعم، فندق أو ...</a></header>
<a class="ban" href="#places"><img id="bi" src="${S.slide % 2 ? '/img/night.jpg' : '/img/room.jpg'}" alt=""><div><h2>فنادق مختارة</h2><span>إقامة مريحة أينما كانت وجهتك</span></div></a><div class="dots">${[0, 1, 2, 3].map((i) => `<i class="${i === S.slide ? 'on' : ''}"></i>`).join('')}</div>${chips()}${locBtn}<p class="c mu">${esc(S.msg)}</p><div style="margin-top:16px">${pinMap(mapItems.slice(0, 1))}</div>
${sec('أماكن قريبة منك', 'اقتراحات حول موقعك الحالي', near && near.items)}${S.me ? '' : empty('loc', 'فعّل موقعك', 'فعّل خدمة الموقع لعرض أقرب الأماكن إلى موقعك الحالي.', '<button class="btn" data-loc>← استخدام موقعي الحالي</button>')}
${sec('أماكن مميزة', 'اختيارات تستحق التجربة', feat.items)}${offersSec(offers)}${sec('شركات السياحة', 'خطط رحلتك مع أفضل الشركات', comp.items, 'companies')}${sec('الأكثر زيارة', 'الأكثر رواجاً هذا الأسبوع', top.items)}`;
  },

  async map() {
    const { items } = await api(placesUrl({ limit: 100 }), { auth: false });
    return bar('الخريطة') + pinMap(items) + `<br>${locBtn}<p class="c mu">${esc(S.msg)}</p>`;
  },

  async places() {
    return bar('استكشف الأماكن', 'home') + `<div class="pad"><label class="search" style="margin:0">${ic('search')}<input id="q" value="${esc(S.q)}" placeholder="ابحث بالاسم أو المدينة أو المنطقة..." maxlength="80" autocomplete="off"></label></div>${chips()}<div id="res">${await listHtml()}</div>`;
  },

  async companies() {
    const [c, a] = await Promise.all([api(placesUrl({ type: 'c' }), { auth: false }), api(placesUrl({ type: 'a' }), { auth: false })]);
    return bar('الشركات') + [...c.items, ...a.items].map((x) => card(x)).join('');
  },

  async favorites() {
    let items = [];
    if (S.fav.length) items = (await api(placesUrl({ ids: S.fav.join(','), limit: 100 }), { auth: false })).items;
    return bar('الأماكن المفضلة') + `<p class="pad mu">${items.length} مكان محفوظ</p>${S.user ? '' : '<p class="pad mu" style="margin-top:6px">سجّل الدخول لحفظ مفضلتك على حسابك وفتحها من أي جهاز.</p>'}<br>` +
      (items.length ? items.map((x) => card(x)).join('') : empty('heart', 'قائمة المفضلة فارغة', 'احفظ الأماكن التي تعجبك لتعود إليها بسهولة لاحقاً', '<a class="btn" href="#places">← استكشف الأماكن</a>'));
  },

  async prefs() {
    const account = S.user
      ? `<div class="box"><div class="it">👤<div>${esc(S.user.name)}<div class="mu">${esc(S.user.email)}</div></div></div><button class="it" data-logout>🚪<div>تسجيل الخروج</div></button></div>`
      : `<div class="box">${item('👤', 'تسجيل الدخول / إنشاء حساب', 'احفظ مفضلتك على حسابك', 'login')}</div>`;
    return bar('الإعدادات') + `<div class="gt">الحساب</div>${account}<div class="gt">المظهر واللغة</div><div class="box"><button class="it" data-theme-btn>🌙<div>الوضع الليلي<div class="mu">${isDark() ? 'الوضع الليلي مفعّل' : 'الوضع الفاتح مفعّل'}</div></div>${isDark() ? '🔵' : '⚪'}</button><div class="it">🌐<div>اللغة<div class="mu">العربية</div></div></div></div>` +
      (S.user ? `<div class="gt">مساهماتي</div><div class="box">${item('➕', 'إضافة مكان أو شركة', 'تُراجع قبل ظهورها للجميع', 'add')}${item('📋', 'طلباتي وعروضي', 'حالة المراجعة وإضافة العروض', 'mine')}</div>` : '') +
      `<div class="gt">عن التطبيق</div><div class="box">${item('ⓘ', 'حول التطبيق', 'وين نروح؟ · دليل سياحي عراقي', 'about')}${item('🛡️', 'سياسة الخصوصية', '', 'privacy')}${item('⚖️', 'شروط الاستخدام', '', 'terms')}</div><div class="gt">الدعم والمشاركة</div><div class="box"><button class="it" data-share>🔗<div>مشاركة التطبيق</div>${ic('go')}</button><div class="it">✉️<div>تواصل معنا<div class="mu">hello@wainnrooh.com</div></div></div></div><p class="c mu">${esc(S.msg)}</p>${logo(54)}<p class="c mu">وين نروح؟<br>الإصدار 2.0.0</p>`;
  },

  async login() {
    if (S.user) { location.hash = 'prefs'; return ''; }
    return bar('تسجيل الدخول', 'prefs') + `<form class="box form" data-form="login" style="padding:16px"><h2>مرحباً بعودتك</h2><label>البريد الإلكتروني<input name="email" type="email" required autocomplete="email" dir="ltr"></label><label>كلمة المرور<input name="password" type="password" required minlength="8" autocomplete="current-password" dir="ltr"></label><p class="err" role="alert">${esc(S.msg)}</p><button class="btn" type="submit">دخول</button></form>
<form class="box form" data-form="register" style="padding:16px"><h2>حساب جديد</h2><label>الاسم<input name="name" required minlength="2" maxlength="80" autocomplete="name"></label><label>البريد الإلكتروني<input name="email" type="email" required autocomplete="email" dir="ltr"></label><label>كلمة المرور (8 أحرف على الأقل)<input name="password" type="password" required minlength="8" maxlength="128" autocomplete="new-password" dir="ltr"></label><button class="btn" type="submit">إنشاء الحساب</button></form>`;
  },

  async about() {
    return bar('حول التطبيق', 'prefs') + `${logo(126)}<h1 class="c">وين نروح؟</h1><p class="c mu">الإصدار 2.0.0</p><br><div class="box" style="padding:16px;line-height:2"><h2>عن التطبيق</h2><p class="mu">دليل سياحي يساعدك على اكتشاف أفضل الأماكن السياحية والمطاعم والفنادق وشركات السياحة القريبة منك في العراق، مع تفاصيل شاملة لكل مكان.</p></div><div class="box"><div class="it">✉️<div>راسلنا<div class="mu">hello@wainnrooh.com</div></div></div></div>`;
  },
  async privacy() { return bar('سياسة الخصوصية', 'prefs') + '<p class="pad mu">لم يُضف النص بعد.</p>'; },
  async terms() { return bar('شروط الاستخدام', 'prefs') + '<p class="pad mu">لم يُضف النص بعد.</p>'; },

  async place(id) {
    const [x, off] = await Promise.all([api(`/places/${id}`, { auth: false }), api(`/offers/place/${id}`, { auth: false }).catch(() => ({ items: [] }))]);
    const maps = `https://www.google.com/maps/search/?api=1&query=${x.lat},${x.lng}`;
    const gallery = x.images && x.images.length > 1 ? `<div class="scroll gallery">${x.images.map((i) => `<img src="${imgUrl(i)}" alt="" loading="lazy">`).join('')}</div>` : '';
    const site = x.website ? `<p><a class="lnk" href="${esc(x.website)}" target="_blank" rel="noopener noreferrer">🌐 الموقع الإلكتروني</a></p>` : '';
    const credit = x.photo_credit && /^https:\/\//.test(x.photo_credit) ? `<p class="mu"><small>الصورة: <a class="lnk" href="${esc(x.photo_credit)}" target="_blank" rel="noopener noreferrer">${/commons\.wikimedia\.org/.test(x.photo_credit) ? 'ويكيميديا كومنز' : /wikipedia\.org/.test(x.photo_credit) ? 'ويكيبيديا' : 'الموقع الرسمي'}</a></small></p>` : '';
    const offers = off.items.length ? `<div class="gt">العروض</div><div class="box">${off.items.map((o) => `<div class="it"><div><b>${esc(o.title)}</b>${o.price_text ? ` <em class="pr">${esc(o.price_text)}</em>` : ''}<div class="mu">${esc(o.details)}${o.valid_until ? ` · حتى ${esc(String(o.valid_until).slice(0, 10))}` : ''}</div></div></div>`).join('')}</div>` : '';
    return bar(esc(x.name), 'places') + card({ ...x, distance: S.me ? haversine(S.me, x) : null }, 0) + gallery +
      `<div class="box" style="padding:16px;line-height:1.9"><p class="mu">${T[x.type][0]} في ${esc(x.area)}</p>${x.description ? `<p>${esc(x.description)}</p>` : ''}${x.services ? `<h3 style="margin-top:10px;white-space:normal">الخدمات</h3><p class="mu" style="white-space:pre-line">${esc(x.services)}</p>` : ''}${x.phone ? `<p dir="ltr" style="text-align:right"><a class="lnk" href="tel:${esc(x.phone)}">${esc(x.phone)}</a></p>` : ''}${site}${x.coord_approx ? '<p class="mu"><small>📌 الموقع تقريبي على مستوى الحي</small></p>' : ''}${credit}<p><a class="btn" href="${maps}" target="_blank" rel="noopener noreferrer">افتح في الخرائط</a></p></div>${offers}`;
  },
};

function haversine([la1, lo1], x) {
  const r = Math.PI / 180;
  const d = Math.acos(Math.min(1, Math.sin(la1 * r) * Math.sin(x.lat * r) + Math.cos(la1 * r) * Math.cos(x.lat * r) * Math.cos((x.lng - lo1) * r))) * 6371;
  return Math.round(d * 10) / 10;
}

async function listHtml() {
  const { items, total } = await api(placesUrl({ type: S.cat, q: S.q.trim(), sort: S.asc ? 'rating_asc' : 'rating_desc', limit: 50 }), { auth: false });
  return `<div class="pad row sp" style="margin:16px 0"><h2>${total} نتيجة</h2><button class="chip" data-sort>☰ ${S.asc ? 'الأقل' : 'الأعلى'} تقييماً</button></div>${items.map((x) => card(x)).join('')}`;
}

/* ───────── الخرائط (Mapbox اختياري) ───────── */
let mapboxLoading;
function loadMapbox() {
  if (!S.mapboxToken) return Promise.resolve(false);
  if (window.mapboxgl) return Promise.resolve(true);
  mapboxLoading ??= new Promise((resolve) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'https://api.mapbox.com/mapbox-gl-js/v3.9.0/mapbox-gl.css';
    document.head.append(css);
    const s = document.createElement('script');
    s.src = 'https://api.mapbox.com/mapbox-gl-js/v3.9.0/mapbox-gl.js';
    s.onload = () => {
      window.mapboxgl.accessToken = S.mapboxToken;
      try { window.mapboxgl.setRTLTextPlugin('https://api.mapbox.com/mapbox-gl-js/plugins/mapbox-gl-rtl-text/v0.3.0/mapbox-gl-rtl-text.js', null, true); } catch { /* تجاهل */ }
      resolve(true);
    };
    s.onerror = () => resolve(false);
    document.head.append(s);
  });
  return mapboxLoading;
}

// خريطة مقيّدة بالعراق: لا يمكن التحرك خارج الحدود، وباقي الدول مغطاة بطبقة رمادية
const IRAQ_BOUNDS = [[38.6, 28.9], [49.1, 37.6]];
function iraqMap(el, extra = {}) {
  const map = new window.mapboxgl.Map({
    container: el, style: 'mapbox://styles/mapbox/streets-v12', language: 'ar',
    bounds: IRAQ_BOUNDS, fitBoundsOptions: { padding: 8 }, maxBounds: IRAQ_BOUNDS, minZoom: 4.5, maxZoom: 17,
    cooperativeGestures: location.hash !== '#map', ...extra,
  });
  map.addControl(new window.mapboxgl.NavigationControl());
  map.on('error', (e) => console.warn('[map]', e.error && e.error.message));
  map.on('load', () => {
    try {
      map.addSource('countries', { type: 'vector', url: 'mapbox://mapbox.country-boundaries-v1' });
      map.addLayer({
        id: 'mask-outside-iraq', type: 'fill', source: 'countries', 'source-layer': 'country_boundaries',
        filter: ['all', ['!=', ['get', 'iso_3166_1'], 'IQ'], ['any', ['==', ['get', 'worldview'], 'all'], ['==', ['get', 'worldview'], 'US']]],
        paint: { 'fill-color': isDark() ? '#0b1220' : '#e8edf5', 'fill-opacity': 1 },
      });
    } catch { /* إن تعذّر تحميل الحدود تبقى القيود على التحرك */ }
  });
  return map;
}

async function realMap(places) {
  S.maps.forEach((m) => m.remove());
  S.maps = [];
  const els = document.querySelectorAll('[data-map]');
  if (!els.length || !(await loadMapbox())) return;
  els.forEach((el) => {
    el.innerHTML = ''; el.dir = 'ltr';
    const map = iraqMap(el);
    places.forEach((x) => {
      const k = new window.mapboxgl.Marker({ color: T[x.type][1] }).setLngLat([x.lng, x.lat]).addTo(map);
      k.getElement().dataset.open = x.id; k.getElement().title = x.name;
    });
    if (S.me) {
      new window.mapboxgl.Marker({ color: '#e11d48' }).setLngLat([S.me[1], S.me[0]]).addTo(map);
      map.jumpTo({ center: [S.me[1], S.me[0]], zoom: 10 });
    }
    S.maps.push(map);
  });
}

/* ───────── الرسم والتوجيه ───────── */
const NAV = [['home', 'الرئيسية', 'home'], ['map', 'الخريطة', 'map'], ['places', 'الأماكن', 'pin'], ['news', 'الأخبار', 'news'], ['favorites', 'المفضلة', 'heart'], ['prefs', 'الإعدادات', 'gear']];
let drawSeq = 0;

async function draw() {
  const seq = ++drawSeq;
  const h = location.hash.slice(1);
  const pm = /^place-(\d+)$/.exec(h);
  const r = pm ? 'place' : V[h] ? h : 'home';
  $('#n').innerHTML = NAV.map(([k, t, i]) => `<a href="#${k}" class="${r === k ? 'on' : ''}"><span>${ic(i)}</span>${t}</a>`).join('');
  let html;
  try {
    html = await V[r](pm ? pm[1] : undefined);
  } catch (e) {
    html = bar('') + errBox(e.message);
  }
  if (seq !== drawSeq) return; // وصل طلب أحدث
  $('#m').innerHTML = html;
  AFTER.forEach((f) => { try { f(r); } catch (e) { console.error(e); } });
  if ($('#m').querySelector('[data-map]')) {
    api(placesUrl({ limit: 100 }), { auth: false }).then((d) => seq === drawSeq && realMap(d.items)).catch(() => {});
  }
}

/* ───────── الأحداث ───────── */
document.addEventListener('click', async (e) => {
  const act = e.target.closest('[data-act]');
  if (act) { e.preventDefault(); try { await ACT[act.dataset.act]?.(act, e); } catch (err) { S.msg = err.message; draw(); } return; }
  const b = e.target.closest('[data-fav],[data-open],[data-cat],[data-sort],[data-loc],[data-theme-btn],[data-share],[data-bell],[data-retry],[data-logout]');
  if (!b) return;
  const d = b.dataset;
  if (d.fav) { e.preventDefault(); await toggleFav(+d.fav); b.classList.toggle('on', S.fav.includes(+d.fav)); if (location.hash === '#favorites') draw(); return; }
  if (d.open) { location.hash = `place-${d.open}`; return; }
  if ('cat' in d) S.cat = d.cat;
  else if ('sort' in d) S.asc = !S.asc;
  else if ('loc' in d) {
    const fail = () => { S.msg = 'تعذّر تحديد موقعك، تحقق من إذن الموقع.'; draw(); };
    if (!navigator.geolocation) return fail();
    navigator.geolocation.getCurrentPosition((p) => { S.me = [p.coords.latitude, p.coords.longitude]; S.msg = 'تم تحديد موقعك'; draw(); }, fail);
    return;
  } else if ('themeBtn' in d) {
    const t = isDark() ? 'light' : 'dark';
    document.documentElement.dataset.theme = t; store.set('theme', t);
  } else if ('share' in d) {
    try { await navigator.clipboard.writeText(location.origin); S.msg = 'تم نسخ الرابط'; } catch { S.msg = 'انسخ رابط الصفحة من المتصفح للمشاركة.'; }
  } else if ('bell' in d) { b.outerHTML = '<small class="mu">لا إشعارات</small>'; return; }
  else if ('logout' in d) { logoutLocal(); S.fav = store.get('fav') || []; }
  draw();
});

document.addEventListener('submit', async (e) => {
  const f = e.target.closest('[data-form]');
  if (!f) return;
  e.preventDefault();
  const kind = f.dataset.form;
  if (FORM[kind]) { e.preventDefault(); try { await FORM[kind](f, Object.fromEntries(new FormData(f))); } catch (err) { const el = f.querySelector('.err'); if (el) el.textContent = err.message; } return; }
  const fd = Object.fromEntries(new FormData(f));
  const btn = f.querySelector('button[type=submit]');
  btn.disabled = true;
  S.msg = '';
  try {
    if (kind === 'login' || kind === 'register') {
      const r = await api(`/auth/${kind}`, { method: 'POST', body: fd, auth: false });
      saveSession(r.token, r.user);
      await syncFavorites();
      location.hash = 'prefs';
      return;
    }
  } catch (err) {
    S.msg = err.message;
  }
  draw();
});

let qTimer;
document.addEventListener('input', (e) => {
  if (e.target.id !== 'q') return;
  S.q = e.target.value;
  clearTimeout(qTimer);
  qTimer = setTimeout(async () => {
    try { $('#res').innerHTML = await listHtml(); } catch (err) { $('#res').innerHTML = errBox(err.message); }
  }, 250); // تأخير بسيط حتى لا نرسل طلباً مع كل حرف
});

window.addEventListener('hashchange', () => { S.msg = ''; draw(); scrollTo(0, 0); });

setInterval(() => {
  const b = $('#bi');
  if (!b || document.hidden) return;
  S.slide = (S.slide + 1) % 4;
  b.src = S.slide % 2 ? '/img/night.jpg' : '/img/room.jpg';
  document.querySelectorAll('.dots i').forEach((d, i) => { d.className = i === S.slide ? 'on' : ''; });
}, 4000);

/* ───────── البدء ───────── */
(async function init() {
  const theme = store.get('theme');
  if (theme) document.documentElement.dataset.theme = theme;
  try { S.mapboxToken = (await api('/config', { auth: false })).mapboxToken || ''; } catch { /* الخريطة البديلة */ }
  if (S.token) {
    try {
      S.user = (await api('/auth/me')).user;
      store.set('user', S.user);
      await syncFavorites();
    } catch { /* الجلسة غير صالحة وتم تنظيفها */ }
  }
  draw();
})();
