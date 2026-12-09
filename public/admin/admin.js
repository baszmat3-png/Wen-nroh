'use strict';

/* ───────── أدوات ───────── */
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* غير متاح */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* غير متاح */ } },
};
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const date = (d) => (d ? new Date(d).toLocaleDateString('ar-IQ-u-nu-latn', { year: 'numeric', month: 'short', day: 'numeric' }) : '—');

const ICONS = {
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  inbox: 'M4 13l2-8h12l2 8M4 13v6h16v-6M4 13h5a3 3 0 006 0h5',
  pin: 'M12 22s7-6 7-12a7 7 0 10-14 0c0 6 7 12 7 12zM12 7v6M9 10h6',
  tag: 'M3 12V4h8l10 10-8 8zM7.5 8.5h.01',
  news: 'M4 5h13v14H4zM17 8h3v9a2 2 0 01-2 2M7 9h7M7 13h7',
  users: 'M16 20v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M9.5 10a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM21 20v-2a4 4 0 00-3-3.870M16 3.130a3.500 3.500 0 010 6.740',
  heart: 'M12 21S3 15 3 8.500A4.700 4.700 0 0112 6a4.700 4.700 0 019 2.500C21 15 12 21 12 21z',
  chat: 'M4 5h16v11H9l-5 4z',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4',
  menu: 'M4 6h16M4 12h16M4 18h16',
  moon: 'M20 14.500A8 8 0 019.500 4 8 8 0 1020 14.500z',
  out: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9',
  globe: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c2.500 2.500 3.500 5.500 3.500 9S14.500 18.500 12 21c-2.500-2.500-3.500-5.500-3.500-9S9.500 5.500 12 3z',
  plus: 'M12 5v14M5 12h14',
  star: 'M12 2l3 6.500 7 .9-5.200 4.800 1.400 7L12 17.800 5.800 21.200l1.400-7L2 9.400l7-.9z',
  check: 'M5 12l5 5L20 7',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
};
const ic = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;

const TYPES = { r: 'مطعم', h: 'فندق', p: 'مكان سياحي', c: 'شركة سياحة', a: 'شركة طيران' };
const TYPE_COLOR = { r: '#e0a526', h: '#5b86ff', p: '#1f4fd8', c: '#12a679', a: '#9b6bff' };
const KINDS = { news: 'خبر', question: 'سؤال', offer: 'عرض' };
const IMAGES = { sam: 'آثار', erb: 'فندق', mnt: 'طبيعة', food: 'مقهى', rest: 'مطعم', off: 'شركة', car: 'سفريات', room: 'غرفة', night: 'ليلي' };
const stPill = (s) => ({ approved: '<span class="pill p-ok">معتمد</span>', pending: '<span class="pill p-wait">قيد المراجعة</span>', rejected: '<span class="pill p-bad">مرفوض</span>' }[s] || '');
const cover = (x) => (x.images && x.images.length ? `/api/images/${x.images[0]}` : `/img/${x.image || 'sam'}.jpg`);

/* ───────── الاتصال ───────── */
const S = { token: store.get('token'), user: store.get('user'), tab: 'overview', stats: null, busy: false };

async function api(path, { method = 'GET', body } = {}) {
  const headers = { Authorization: `Bearer ${S.token}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try { res = await fetch(`/api${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined }); }
  catch { throw new Error('تعذّر الاتصال بالخادم'); }
  if (res.status === 401) { logout(); throw new Error('انتهت الجلسة'); }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'حدث خطأ');
  return data;
}

function toast(msg, err) {
  const t = document.createElement('div');
  t.className = `toast${err ? ' err' : ''}`;
  t.textContent = msg;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 3500);
}
const run = async (fn, ok) => {
  try { const r = await fn(); if (ok) toast(ok); return r; } catch (e) { toast(e.message, true); return undefined; }
};

/* ───────── المظهر ───────── */
function applyTheme() {
  const t = store.get('adm-theme');
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
}
function toggleTheme() {
  const dark = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light')) === 'dark';
  store.set('adm-theme', dark ? 'light' : 'dark');
  applyTheme();
}

/* ───────── الرسوم ───────── */
function lineChart(series, keys, colors) {
  const W = 640, H = 230, L = 34, R = 10, T = 14, B = 28;
  const max = Math.max(4, ...series.flatMap((d) => keys.map((k) => d[k])));
  const top = Math.ceil(max / 4) * 4;
  const x = (i) => L + ((W - L - R) * i) / (series.length - 1);
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const grid = [0, 1, 2, 3, 4].map((g) => { const v = (top / 4) * g; return `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--ln)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`; }).join('');
  const labels = series.map((d, i) => (i % 2 === 0 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${+d.day.slice(8)}</text>` : '')).join('');
  const paths = keys.map((k, ki) => {
    const pts = series.map((d, i) => `${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`);
    const area = ki === 0 ? `<path d="M${x(0)},${y(0)} L${pts.join(' L')} L${x(series.length - 1)},${y(0)}Z" fill="${colors[ki]}" opacity=".12"/>` : '';
    return `${area}<polyline points="${pts.join(' ')}" fill="none" stroke="${colors[ki]}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>` +
      `<circle cx="${x(series.length - 1)}" cy="${y(series[series.length - 1][k])}" r="4" fill="${colors[ki]}"/>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="نشاط آخر 14 يوماً" direction="ltr">${grid}${labels}${paths}</svg>`;
}
function donut(rows) {
  const total = rows.reduce((a, r) => a + r.n, 0) || 1;
  const R = 52, C = 2 * Math.PI * R;
  let off = 0;
  const segs = rows.map((r) => { const len = (r.n / total) * C; const s = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${TYPE_COLOR[r.type]}" stroke-width="22" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"/>`; off += len; return s; }).join('');
  return `<div class="donut"><svg viewBox="0 0 140 140" width="140" height="140" role="img" aria-label="توزيع الأنواع"><circle r="${R}" cx="70" cy="70" fill="none" stroke="var(--soft)" stroke-width="22"/>${segs}<text x="70" y="76" text-anchor="middle" style="font-size:22px;font-weight:800;fill:var(--tx);font-family:'Noto Kufi Arabic'">${fmt(total)}</text></svg>
  <ul>${rows.map((r) => `<li><i style="background:${TYPE_COLOR[r.type]}"></i>${TYPES[r.type]}<b>${r.n}</b></li>`).join('')}</ul></div>`;
}

/* ───────── الصفحات ───────── */
const TABS = [['overview', 'نظرة عامة', 'grid'], ['review', 'المراجعة', 'inbox'], ['places', 'الأماكن والشركات', 'pin'], ['offers', 'العروض', 'tag'], ['posts', 'المنشورات', 'news'], ['users', 'المستخدمون', 'users']];
const TITLES = Object.fromEntries(TABS.map(([k, t]) => [k, t]));
const F = { places: { q: '', status: '' }, offers: { status: '' }, users: { q: '' } };

const V = {
  async overview() {
    const [st, ov, health] = await Promise.all([api('/admin/stats'), api('/admin/overview'), fetch('/api/health').then((r) => r.ok).catch(() => false)]);
    S.stats = st;
    const pend = st.pending_places + st.pending_offers;
    const recentIc = { place: 'pin', post: 'news', user: 'user' };
    const recentTx = { place: 'طلب مكان جديد', post: 'منشور جديد', user: 'مستخدم جديد' };
    return `<div class="grid g4">
      <div class="card stat"><div class="ic">${ic('users')}</div><div><b>${fmt(st.users)}</b><span>مستخدم · ${fmt(st.new_users)} جديد هذا الأسبوع</span></div></div>
      <div class="card stat alt"><div class="ic">${ic('pin')}</div><div><b>${fmt(st.places)}</b><span>مكان وشركة معتمدة</span></div></div>
      <div class="card stat alt2"><div class="ic">${ic('news')}</div><div><b>${fmt(st.posts)}</b><span>منشور · ${fmt(st.comments)} تعليق</span></div></div>
      <a class="card stat warn" href="#review"><div class="ic">${ic('inbox')}</div><div><b>${fmt(pend)}</b><span>بانتظار المراجعة</span></div></a>
    </div>
    <div class="grid g2">
      <section class="card"><div class="card-h"><h2>النشاط آخر 14 يوماً</h2><div class="legend"><span><i style="background:#1f4fd8"></i>مستخدمون</span><span><i style="background:#e0a526"></i>منشورات</span><span><i style="background:#12a679"></i>أماكن مقترحة</span></div></div>
        <div class="card-b">${lineChart(ov.series, ['users', 'posts', 'places'], ['#1f4fd8', '#e0a526', '#12a679'])}</div></section>
      <section class="card"><div class="card-h"><h2>توزيع الأماكن</h2></div><div class="card-b">${ov.by_type.length ? donut(ov.by_type) : '<div class="empty">لا توجد بيانات</div>'}</div></section>
    </div>
    <div class="grid g2">
      <section class="card"><div class="card-h"><h2>آخر النشاطات</h2></div><div class="card-b"><ul class="feed">${ov.recent.map((r) => `<li><span class="dot">${ic(recentIc[r.kind])}</span><div class="t"><b>${esc(r.title)}</b><small class="mu">${recentTx[r.kind]}</small></div><small class="mu">${date(r.created_at)}</small></li>`).join('') || '<div class="empty">لا يوجد نشاط</div>'}</ul></div></section>
      <section class="card"><div class="card-h"><h2>حالة النظام</h2></div><div class="card-b" style="display:flex;flex-direction:column;gap:12px">
        <div class="cell">${health ? '<span class="pill p-ok">الخادم وقاعدة البيانات يعملان</span>' : '<span class="pill p-bad">مشكلة في الاتصال</span>'}</div>
        <div class="mu">المفضلات المحفوظة: <b class="num">${fmt(st.favorites)}</b></div>
        <a class="btn sec" href="/" target="_blank" rel="noopener">${ic('globe')} فتح التطبيق</a></div></section>
    </div>`;
  },

  async review() {
    const r = await api('/admin/review');
    const place = (x) => `<article class="card review" data-pid="${x.id}">
      <div class="gal">${(x.images.length ? x.images : [null]).slice(0, 5).map((i) => `<img src="${i ? `/api/images/${i}` : `/img/${x.image}.jpg`}" alt="" loading="lazy">`).join('')}</div>
      <div class="rv"><div class="cell" style="justify-content:space-between"><h3>${esc(x.name)}</h3><span class="pill p-type">${TYPES[x.type]}</span></div>
        <small class="mu">أُرسل ${date(x.created_at)} بواسطة ${esc(x.owner_name || '—')} (${esc(x.owner_email || '')})</small>
        <dl class="kv"><dt>المنطقة</dt><dd>${esc(x.area)}</dd><dt>الوصف</dt><dd>${esc(x.description)}</dd>${x.services ? `<dt>الخدمات</dt><dd>${esc(x.services)}</dd>` : ''}${x.phone ? `<dt>الهاتف</dt><dd class="num">${esc(x.phone)}</dd>` : ''}${x.website ? `<dt>الموقع</dt><dd><a class="num" style="color:var(--lapis)" href="${esc(x.website)}" target="_blank" rel="noopener noreferrer">${esc(x.website)}</a></dd>` : ''}
        <dt>الموقع</dt><dd><a style="color:var(--lapis)" href="https://www.google.com/maps/search/?api=1&query=${x.lat},${x.lng}" target="_blank" rel="noopener noreferrer">${(+x.lat).toFixed(5)}, ${(+x.lng).toFixed(5)} · فتح في الخرائط</a></dd></dl>
        <div class="reject"><button class="btn ok" data-act="approve-place" data-id="${x.id}">${ic('check')} اعتماد</button><input id="rs-p${x.id}" placeholder="سبب الرفض (اختياري)" maxlength="300"><button class="btn bad" data-act="reject-place" data-id="${x.id}">رفض</button></div></div></article>`;
    const offer = (o) => `<tr><td><b>${esc(o.title)}</b><small class="mu">${esc(o.details)}</small></td><td>${esc(o.place_name)}</td><td>${esc(o.price_text) || '—'}</td><td>${esc(o.owner_name || '—')}</td>
      <td><div class="acts"><input id="rs-o${o.id}" class="in" style="width:150px" placeholder="سبب الرفض" maxlength="300"><button class="btn sm ok" data-act="approve-offer" data-id="${o.id}">اعتماد</button><button class="btn sm bad" data-act="reject-offer" data-id="${o.id}">رفض</button></div></td></tr>`;
    return `<h2 class="kufi">أماكن وشركات (${r.places.length})</h2>${r.places.map(place).join('') || `<div class="card empty">${ic('check')}لا توجد طلبات بانتظار المراجعة</div>`}
      <h2 class="kufi">عروض (${r.offers.length})</h2><section class="card"><div class="table-wrap">${r.offers.length ? `<table><thead><tr><th>العرض</th><th>المكان</th><th>السعر</th><th>صاحب الطلب</th><th></th></tr></thead><tbody>${r.offers.map(offer).join('')}</tbody></table>` : `<div class="empty">${ic('check')}لا توجد عروض بانتظار المراجعة</div>`}</div></section>`;
  },

  async places() {
    const p = new URLSearchParams();
    if (F.places.q) p.set('q', F.places.q);
    if (F.places.status) p.set('status', F.places.status);
    const { items } = await api(`/admin/places?${p}`);
    S.places = Object.fromEntries(items.map((x) => [x.id, x]));
    const row = (x) => `<tr><td><div class="cell"><img class="thumb" src="${cover(x)}" alt="" loading="lazy"><div style="min-width:0"><b>${esc(x.name)}</b><small class="mu">${esc(x.area)}</small></div></div></td>
      <td><span class="pill p-type">${TYPES[x.type]}</span></td><td class="num">${x.rating.toFixed(1)}</td>
      <td>${x.active ? stPill(x.status) : '<span class="pill p-off">مخفي</span>'}</td>
      <td><button class="star ${x.featured ? 'on' : ''}" data-act="feature" data-id="${x.id}" title="مميز" aria-label="تمييز">${ic('star')}</button></td>
      <td><div class="acts">${x.status !== 'approved' ? `<button class="btn sm ok" data-act="approve-place" data-id="${x.id}">اعتماد</button>` : ''}<button class="btn sm sec" data-act="edit-place" data-id="${x.id}">تعديل</button><button class="btn sm line" data-act="toggle-place" data-id="${x.id}">${x.active ? 'إخفاء' : 'إظهار'}</button></div></td></tr>`;
    return `<div class="toolbar"><div class="search">${ic('search')}<input id="f-q" value="${esc(F.places.q)}" placeholder="ابحث بالاسم أو المنطقة" data-filter="places.q"></div>
      <select data-filter="places.status" aria-label="الحالة"><option value="">كل الحالات</option>${[['approved', 'معتمد'], ['pending', 'قيد المراجعة'], ['rejected', 'مرفوض']].map(([k, v]) => `<option value="${k}" ${F.places.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <span class="sp"></span><button class="btn" data-act="new-place">${ic('plus')} إضافة مكان</button></div>
      <section class="card"><div class="table-wrap">${items.length ? `<table><thead><tr><th>المكان</th><th>النوع</th><th>التقييم</th><th>الحالة</th><th>مميز</th><th></th></tr></thead><tbody>${items.map(row).join('')}</tbody></table>` : `<div class="empty">${ic('pin')}لا توجد نتائج</div>`}</div></section>`;
  },

  async offers() {
    const { items } = await api(`/admin/offers?status=${F.offers.status}`);
    const row = (o) => `<tr><td><b>${esc(o.title)}</b><small class="mu">${esc(o.details)}</small></td><td>${esc(o.place_name)}</td><td>${esc(o.price_text) || '—'}</td><td class="num">${o.valid_until ? esc(String(o.valid_until).slice(0, 10)) : '—'}</td><td>${esc(o.owner_name || '—')}</td><td>${stPill(o.status)}</td>
      <td><div class="acts">${o.status !== 'approved' ? `<button class="btn sm ok" data-act="approve-offer" data-id="${o.id}">اعتماد</button>` : ''}${o.status !== 'rejected' ? `<button class="btn sm line" data-act="reject-offer-p" data-id="${o.id}">رفض</button>` : ''}<button class="btn sm bad" data-act="del-offer" data-id="${o.id}">حذف</button></div></td></tr>`;
    return `<div class="toolbar"><select data-filter="offers.status" aria-label="الحالة"><option value="">كل الحالات</option>${[['pending', 'قيد المراجعة'], ['approved', 'معتمد'], ['rejected', 'مرفوض']].map(([k, v]) => `<option value="${k}" ${F.offers.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <section class="card"><div class="table-wrap">${items.length ? `<table><thead><tr><th>العرض</th><th>المكان</th><th>السعر</th><th>ينتهي</th><th>صاحب الطلب</th><th>الحالة</th><th></th></tr></thead><tbody>${items.map(row).join('')}</tbody></table>` : `<div class="empty">${ic('tag')}لا توجد عروض</div>`}</div></section>`;
  },

  async posts() {
    const { items } = await api('/admin/posts?limit=100');
    const row = (x) => `<tr><td><span class="pill p-type">${KINDS[x.kind]}</span></td><td><b>${esc(x.title)}</b><small class="mu">${esc(x.body.slice(0, 90))}</small></td><td>${esc(x.author)}</td>
      <td class="num">${x.likes} ♥ · ${x.comments} 💬</td><td>${x.hidden ? '<span class="pill p-off">مخفي</span>' : '<span class="pill p-ok">ظاهر</span>'}</td><td class="mu">${date(x.created_at)}</td>
      <td><div class="acts"><button class="btn sm sec" data-act="comments" data-id="${x.id}">التعليقات</button><button class="btn sm line" data-act="hide-post" data-id="${x.id}" data-hidden="${x.hidden ? 0 : 1}">${x.hidden ? 'إظهار' : 'إخفاء'}</button><button class="btn sm bad" data-act="del-post" data-id="${x.id}">حذف</button></div></td></tr>`;
    return `<section class="card"><div class="table-wrap">${items.length ? `<table><thead><tr><th>النوع</th><th>المنشور</th><th>الكاتب</th><th>التفاعل</th><th>الحالة</th><th>التاريخ</th><th></th></tr></thead><tbody>${items.map(row).join('')}</tbody></table>` : `<div class="empty">${ic('news')}لا توجد منشورات</div>`}</div></section>`;
  },

  async users() {
    const { items } = await api(`/admin/users?q=${encodeURIComponent(F.users.q)}`);
    const row = (u) => `<tr><td><div class="cell"><span class="avatar">${esc((u.name || '?').slice(0, 1))}</span><div style="min-width:0"><b>${esc(u.name)}</b><small class="mu num">${esc(u.email)}</small></div></div></td>
      <td>${u.id === S.user.id ? '<span class="pill p-type">أنت</span>' : `<select data-role="${u.id}" aria-label="الدور"><option value="user" ${u.role === 'user' ? 'selected' : ''}>مستخدم</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>مشرف</option></select>`}</td>
      <td class="mu">${date(u.created_at)}</td><td>${u.banned ? '<span class="pill p-bad">موقوف</span>' : '<span class="pill p-ok">نشط</span>'}</td>
      <td><div class="acts">${u.id === S.user.id ? '' : `<button class="btn sm ${u.banned ? 'ok' : 'bad'}" data-act="ban" data-id="${u.id}" data-banned="${u.banned ? 0 : 1}">${u.banned ? 'رفع الإيقاف' : 'إيقاف'}</button>`}</div></td></tr>`;
    return `<div class="toolbar"><div class="search">${ic('search')}<input id="f-q" value="${esc(F.users.q)}" placeholder="ابحث بالاسم أو البريد" data-filter="users.q"></div></div>
      <section class="card"><div class="table-wrap">${items.length ? `<table><thead><tr><th>المستخدم</th><th>الدور</th><th>انضم</th><th>الحالة</th><th></th></tr></thead><tbody>${items.map(row).join('')}</tbody></table>` : `<div class="empty">${ic('users')}لا توجد نتائج</div>`}</div></section>`;
  },
};

/* ───────── الرسم العام ───────── */
function loginView(msg = '') {
  return `<div class="login"><form class="box" id="login"><img src="/img/logo.jpg" alt=""><h1>لوحة تحكم وين نروح</h1><p class="mu" style="text-align:center">سجّل الدخول بحساب مشرف</p>
    <label class="field">البريد الإلكتروني<input name="email" type="email" required autocomplete="email" dir="ltr"></label>
    <label class="field">كلمة المرور<input name="password" type="password" required autocomplete="current-password" dir="ltr"></label>
    <p class="err" role="alert">${esc(msg)}</p><button class="btn" type="submit">دخول</button></form></div>`;
}

function shell() {
  const pend = S.stats ? S.stats.pending_places + S.stats.pending_offers : 0;
  return `<div class="shell"><aside class="side" id="side"><div class="brand"><img src="/img/logo.jpg" alt=""><div><b class="kufi">وين نروح؟</b><small>لوحة التحكم</small></div></div>
    <nav class="nav" aria-label="الأقسام">${TABS.map(([k, t, i]) => `<a href="#${k}" class="${S.tab === k ? 'on' : ''}" data-nav>${ic(i)}${t}${k === 'review' && pend ? `<span class="badge">${pend}</span>` : ''}</a>`).join('')}<hr><a href="/" target="_blank" rel="noopener">${ic('globe')}فتح التطبيق</a></nav>
    <div class="side-foot"><div class="me"><span class="avatar">${esc((S.user.name || '?').slice(0, 1))}</span><div style="min-width:0"><b>${esc(S.user.name)}</b><small>${esc(S.user.email)}</small></div></div>
    <button class="ghost" data-act="theme">${ic('moon')}تبديل المظهر</button><button class="ghost" data-act="logout">${ic('out')}تسجيل الخروج</button></div></aside>
    <div class="main"><header class="top"><button class="menu-btn" data-act="menu" aria-label="القائمة">${ic('menu')}</button><h1>${TITLES[S.tab]}</h1><span class="sp"></span><button class="icon-btn" data-act="theme" aria-label="تبديل المظهر">${ic('moon')}</button></header>
    <main class="page" id="page"><div class="empty">جارٍ التحميل…</div></main></div></div>`;
}

let seq = 0;
async function renderPage() {
  const my = ++seq;
  const page = $('#page');
  if (!page) return;
  let html;
  try { html = await V[S.tab](); } catch (e) { html = `<div class="card empty">${esc(e.message)}<button class="btn sec" data-act="reload">إعادة المحاولة</button></div>`; }
  if (my !== seq) return;
  page.innerHTML = html;
  // تحديث شارة المراجعة
  if (S.stats) {
    const n = S.stats.pending_places + S.stats.pending_offers;
    const a = $('.nav a[href="#review"]');
    a?.querySelector('.badge')?.remove();
    if (a && n) a.insertAdjacentHTML('beforeend', `<span class="badge">${n}</span>`);
  }
}
async function refreshStats() { try { S.stats = await api('/admin/stats'); } catch { /* تجاهل */ } }

function route() {
  const t = location.hash.slice(1);
  S.tab = TITLES[t] ? t : 'overview';
  if (!S.user) return;
  $('#side')?.classList.remove('open');
  $('.scrim')?.remove();
  document.querySelectorAll('.nav a[data-nav]').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === `#${S.tab}`));
  $('.top h1').textContent = TITLES[S.tab];
  renderPage();
}

async function boot() {
  applyTheme();
  const app = $('#app');
  if (!S.token || !S.user || S.user.role !== 'admin') { app.innerHTML = loginView(); return; }
  try { S.user = (await api('/auth/me')).user; } catch { app.innerHTML = loginView(); return; }
  if (S.user.role !== 'admin') { logout('هذا الحساب ليس مشرفاً'); return; }
  await refreshStats();
  app.innerHTML = shell();
  route();
}
function logout(msg = '') {
  S.token = null; S.user = null;
  store.del('token'); store.del('user');
  $('#app').innerHTML = loginView(msg);
}

/* ───────── نوافذ ───────── */
const dlg = $('#dlg');
function openDlg(title, body, footer = '') {
  dlg.innerHTML = `<div class="dlg-h"><h2 style="font-size:17px">${title}</h2><button class="icon-btn" data-act="close" aria-label="إغلاق">✕</button></div>${body}${footer}`;
  if (!dlg.open) dlg.showModal();
}
const closeDlg = () => dlg.open && dlg.close();

function placeForm(x) {
  const v = x || { type: 'p', rating: 4, featured: false, active: true, image: 'sam' };
  return `<form id="pform" data-id="${x ? x.id : ''}"><div class="dlg-b">
    <div class="two"><label class="field">الاسم<input name="name" required minlength="2" maxlength="120" value="${esc(v.name)}"></label><label class="field">المنطقة<input name="area" required maxlength="120" value="${esc(v.area)}"></label></div>
    <div class="two"><label class="field">النوع<select name="type">${Object.entries(TYPES).map(([k, t]) => `<option value="${k}" ${v.type === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="field">التقييم (0-5)<input name="rating" type="number" min="0" max="5" step="0.1" value="${v.rating}" dir="ltr"></label></div>
    <div class="two"><label class="field">خط العرض<input name="lat" type="number" step="any" required value="${v.lat ?? ''}" dir="ltr"></label><label class="field">خط الطول<input name="lng" type="number" step="any" required value="${v.lng ?? ''}" dir="ltr"></label></div>
    <div class="two"><label class="field">الهاتف<input name="phone" maxlength="30" value="${esc(v.phone)}" dir="ltr"></label><label class="field">الموقع الإلكتروني<input name="website" maxlength="200" value="${esc(v.website)}" dir="ltr" placeholder="https://"></label></div>
    <label class="field">الصورة الافتراضية<select name="image">${Object.entries(IMAGES).map(([k, t]) => `<option value="${k}" ${v.image === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="field">الوصف<textarea name="description" rows="3" maxlength="2000">${esc(v.description)}</textarea></label>
    <label class="field">الخدمات<textarea name="services" rows="3" maxlength="2000">${esc(v.services)}</textarea></label>
    <div class="two"><label class="check"><input type="checkbox" name="featured" ${v.featured ? 'checked' : ''}>مميز</label><label class="check"><input type="checkbox" name="active" ${v.active ? 'checked' : ''}>ظاهر للجميع</label></div>
    <p class="err" role="alert"></p></div>
    <div class="dlg-f"><button class="btn line" type="button" data-act="close">إلغاء</button><button class="btn" type="submit">حفظ</button></div></form>`;
}

/* ───────── الأحداث ───────── */
const reason = (id) => ($(`#${id}`)?.value || '').trim();
const reload = async () => { await refreshStats(); await renderPage(); };

const ACT = {
  theme: toggleTheme,
  logout: () => logout(),
  close: closeDlg,
  reload: () => renderPage(),
  menu() {
    const side = $('#side');
    side.classList.toggle('open');
    if (side.classList.contains('open')) { const s = document.createElement('div'); s.className = 'scrim'; s.onclick = () => { side.classList.remove('open'); s.remove(); }; document.body.append(s); }
  },
  'approve-place': async (el) => { await run(() => api(`/admin/places/${el.dataset.id}/approve`, { method: 'POST' }), 'تم الاعتماد'); await reload(); },
  'reject-place': async (el) => { await run(() => api(`/admin/places/${el.dataset.id}/reject`, { method: 'POST', body: { reason: reason(`rs-p${el.dataset.id}`) } }), 'تم الرفض'); await reload(); },
  'approve-offer': async (el) => { await run(() => api(`/admin/offers/${el.dataset.id}/approve`, { method: 'POST' }), 'تم اعتماد العرض'); await reload(); },
  'reject-offer': async (el) => { await run(() => api(`/admin/offers/${el.dataset.id}/reject`, { method: 'POST', body: { reason: reason(`rs-o${el.dataset.id}`) } }), 'تم رفض العرض'); await reload(); },
  'reject-offer-p': async (el) => { const r = prompt('سبب الرفض (اختياري)') ?? null; if (r === null) return; await run(() => api(`/admin/offers/${el.dataset.id}/reject`, { method: 'POST', body: { reason: r } }), 'تم رفض العرض'); await reload(); },
  'del-offer': async (el) => { if (!confirm('حذف العرض نهائياً؟')) return; await run(() => api(`/admin/offers/${el.dataset.id}`, { method: 'DELETE' }), 'تم الحذف'); await reload(); },
  feature: async (el) => { const x = S.places[el.dataset.id]; await run(() => api(`/admin/places/${x.id}`, { method: 'PUT', body: { featured: !x.featured } })); await renderPage(); },
  'toggle-place': async (el) => { const x = S.places[el.dataset.id]; await run(() => api(`/admin/places/${x.id}`, { method: 'PUT', body: { active: !x.active } }), x.active ? 'تم الإخفاء' : 'تم الإظهار'); await reload(); },
  'new-place': () => openDlg('إضافة مكان', placeForm(null)),
  'edit-place': (el) => openDlg('تعديل المكان', placeForm(S.places[el.dataset.id])),
  'hide-post': async (el) => { await run(() => api(`/admin/posts/${el.dataset.id}`, { method: 'PUT', body: { hidden: el.dataset.hidden === '1' } })); await renderPage(); },
  'del-post': async (el) => { if (!confirm('حذف المنشور وكل تعليقاته نهائياً؟')) return; await run(() => api(`/admin/posts/${el.dataset.id}`, { method: 'DELETE' }), 'تم الحذف'); await reload(); },
  comments: async (el) => {
    const { items } = await api(`/admin/posts/${el.dataset.id}/comments`);
    openDlg('التعليقات', `<div class="dlg-b">${items.map((c) => `<div class="cm-item"><div><b>${esc(c.author)}</b> <small class="mu">${date(c.created_at)}</small><p>${esc(c.body)}</p></div><button class="btn sm bad" data-act="del-comment" data-id="${c.id}" data-post="${el.dataset.id}">حذف</button></div>`).join('') || '<div class="empty">لا توجد تعليقات</div>'}</div>`);
  },
  'del-comment': async (el) => { await run(() => api(`/admin/comments/${el.dataset.id}`, { method: 'DELETE' }), 'تم حذف التعليق'); el.closest('.cm-item').remove(); },
  ban: async (el) => { await run(() => api(`/admin/users/${el.dataset.id}`, { method: 'PUT', body: { banned: el.dataset.banned === '1' } }), 'تم التحديث'); await renderPage(); },
};

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || !ACT[el.dataset.act]) return;
  e.preventDefault();
  await ACT[el.dataset.act](el, e);
});

document.addEventListener('change', async (e) => {
  const sel = e.target;
  if (sel.dataset.filter) { const [a, b] = sel.dataset.filter.split('.'); F[a][b] = sel.value; renderPage(); }
  else if (sel.dataset.role) { await run(() => api(`/admin/users/${sel.dataset.role}`, { method: 'PUT', body: { role: sel.value } }), 'تم تغيير الدور'); renderPage(); }
});
let ft;
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.dataset.filter || el.tagName === 'SELECT') return;
  const [a, b] = el.dataset.filter.split('.');
  F[a][b] = el.value;
  clearTimeout(ft);
  ft = setTimeout(async () => { await renderPage(); const i = $('#f-q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300);
});

document.addEventListener('submit', async (e) => {
  const f = e.target;
  if (f.id === 'login') {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    const btn = f.querySelector('button');
    btn.disabled = true;
    try {
      const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'فشل الدخول');
      if (data.user.role !== 'admin') throw new Error('هذا الحساب ليس مشرفاً');
      S.token = data.token; S.user = data.user;
      store.set('token', data.token); store.set('user', data.user);
      boot();
    } catch (err) {
      $('#app').innerHTML = loginView(err.message);
    }
  } else if (f.id === 'pform') {
    e.preventDefault();
    const fd = new FormData(f);
    const body = Object.fromEntries(fd);
    body.featured = fd.has('featured');
    body.active = fd.has('active');
    body.lat = +body.lat; body.lng = +body.lng; body.rating = +body.rating;
    const id = f.dataset.id;
    try {
      await api(id ? `/admin/places/${id}` : '/admin/places', { method: id ? 'PUT' : 'POST', body });
      closeDlg();
      toast('تم الحفظ');
      await reload();
    } catch (err) { f.querySelector('.err').textContent = err.message; }
  }
});

window.addEventListener('hashchange', route);
boot();
