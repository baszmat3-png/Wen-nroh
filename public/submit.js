'use strict';

/* مساهمات المستخدمين: رفع الصور، إضافة مكان/شركة مع تحديد الموقع، متابعة الطلبات، العروض */

// تصغير الصورة في المتصفح قبل الرفع (أقصى بعد 1280px، JPEG) لتخفيف الحمل على الخادم والقاعدة
async function uploadImage(file) {
  if (!S.token) throw new Error('سجّل الدخول أولاً');
  if (!/^image\//.test(file.type)) throw new Error('اختر ملف صورة');
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error('تعذّرت قراءة الصورة');
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(bmp.width * k);
  cv.height = Math.round(bmp.height * k);
  cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  let blob;
  for (const q of [0.82, 0.7, 0.55, 0.4]) {
    blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= 550 * 1024) break;
  }
  if (!blob || blob.size > 600 * 1024) throw new Error('الصورة كبيرة جداً');
  const res = await fetch('/api/images', { method: 'POST', headers: { 'Content-Type': 'image/jpeg', Authorization: `Bearer ${S.token}` }, body: blob });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'فشل رفع الصورة');
  return data.id;
}

const AD = { images: [], lat: '', lng: '', done: false };
const STATUS = { pending: ['⏳ قيد المراجعة', 'st-pending'], approved: ['✅ معتمد', 'st-ok'], rejected: ['❌ مرفوض', 'st-bad'] };
const pill = (s) => `<span class="pill ${STATUS[s][1]}">${STATUS[s][0]}</span>`;
const loginGate = (title) => bar(title, 'prefs') + empty('heart', 'يلزم تسجيل الدخول', 'سجّل الدخول لتضيف أماكنك وعروضك.', '<a class="btn" href="#login">تسجيل الدخول</a>');

const thumbs = () => AD.images.map((id) => `<img src="${imgUrl(id)}" alt="" class="th">`).join('');

V.add = async function add() {
  if (!S.user) return loginGate('إضافة مكان');
  if (AD.done) {
    AD.done = false;
    return bar('إضافة مكان', 'prefs') + empty('pin', 'تم الإرسال', 'سنراجع طلبك وسيظهر للجميع بعد الموافقة.', '<a class="btn" href="#mine">متابعة طلباتي</a>');
  }
  const types = Object.entries(T).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('');
  return bar('إضافة مكان أو شركة', 'prefs') + `<form class="box form" data-form="addplace" style="padding:16px">
    <label>النوع<select name="type">${types}</select></label>
    <label>الاسم<input name="name" required minlength="2" maxlength="120"></label>
    <label>المنطقة (مثال: بغداد، الكرادة)<input name="area" required maxlength="120"></label>
    <label>الوصف<textarea name="description" required minlength="10" maxlength="2000" rows="4"></textarea></label>
    <label>الخدمات (للشركات: سطر لكل خدمة)<textarea name="services" maxlength="2000" rows="3"></textarea></label>
    <label>رقم الهاتف<input name="phone" maxlength="30" dir="ltr" inputmode="tel"></label>
    <label>الموقع الإلكتروني<input name="website" maxlength="200" dir="ltr" placeholder="https://"></label>
    <div><b>الصور (حتى 5)</b><div class="row" style="margin-top:8px;flex-wrap:wrap" id="thumbs">${thumbs()}</div>
      <label class="filebtn" style="margin-top:8px">📷 إضافة صور<input type="file" accept="image/*" multiple data-file="place" hidden></label><span id="pstat" class="mu"></span></div>
    <div><b>الموقع على الخريطة</b>
      <div class="row" style="margin:8px 0;flex-wrap:wrap"><button class="chip" type="button" data-act="aloc">📍 استخدم موقعي الحالي</button></div>
      <div id="pick" class="pick" hidden></div>
      <div class="row"><label style="flex:1">خط العرض<input name="lat" type="number" step="any" dir="ltr" value="${esc(AD.lat)}" data-coord="lat"></label><label style="flex:1">خط الطول<input name="lng" type="number" step="any" dir="ltr" value="${esc(AD.lng)}" data-coord="lng"></label></div>
      <small class="mu" id="pnote">اضغط على الخريطة لتحديد المكان، أو أدخل الإحداثيات.</small></div>
    <p class="err" role="alert"></p><button class="btn" type="submit">إرسال للمراجعة</button></form>`;
};

/* اختيار الموقع */
let pickMap, pickMarker;
function setPoint(lat, lng, fly) {
  AD.lat = +(+lat).toFixed(6); AD.lng = +(+lng).toFixed(6);
  const la = document.querySelector('[data-coord=lat]'), lo = document.querySelector('[data-coord=lng]');
  if (la) la.value = AD.lat;
  if (lo) lo.value = AD.lng;
  if (pickMap) {
    if (!pickMarker) pickMarker = new window.mapboxgl.Marker({ color: '#e11d48', draggable: true }).setLngLat([AD.lng, AD.lat]).addTo(pickMap).on('dragend', () => { const p = pickMarker.getLngLat(); setPoint(p.lat, p.lng); });
    pickMarker.setLngLat([AD.lng, AD.lat]);
    if (fly) pickMap.flyTo({ center: [AD.lng, AD.lat], zoom: 14 });
  }
}
AFTER.push(async (r) => {
  pickMap?.remove(); pickMap = pickMarker = null;
  if (r !== 'add') return;
  if (!(await loadMapbox())) return;
  const el = document.getElementById('pick');
  if (!el) return;
  el.hidden = false; el.dir = 'ltr';
  pickMap = new window.mapboxgl.Map({ container: el, style: 'mapbox://styles/mapbox/streets-v12', center: AD.lng ? [AD.lng, AD.lat] : [44.4, 33.3], zoom: AD.lng ? 14 : 5, language: 'ar', cooperativeGestures: true });
  pickMap.addControl(new window.mapboxgl.NavigationControl());
  pickMap.on('click', (e) => setPoint(e.lngLat.lat, e.lngLat.lng));
  if (AD.lng) setPoint(AD.lat, AD.lng);
});
ACT.aloc = () => {
  const note = document.getElementById('pnote');
  if (!navigator.geolocation) { note.textContent = 'المتصفح لا يدعم تحديد الموقع.'; return; }
  navigator.geolocation.getCurrentPosition((p) => { setPoint(p.coords.latitude, p.coords.longitude, true); note.textContent = 'تم تحديد موقعك. عدّله بالسحب على الخريطة إن لزم.'; }, () => { note.textContent = 'تعذّر تحديد موقعك، تحقق من الإذن.'; });
};
document.addEventListener('input', (e) => {
  const c = e.target.dataset?.coord;
  if (!c) return;
  AD[c] = e.target.value === '' ? '' : +e.target.value;
  if (AD.lat !== '' && AD.lng !== '' && pickMap) setPoint(AD.lat, AD.lng);
});

document.addEventListener('change', async (e) => {
  const f = e.target.closest('[data-file="place"]');
  if (!f) return;
  const stat = document.getElementById('pstat');
  const files = [...f.files].slice(0, 5 - AD.images.length);
  for (const file of files) {
    stat.textContent = 'جارٍ رفع الصور…';
    try { AD.images.push(await uploadImage(file)); } catch (err) { stat.textContent = err.message; return; }
    document.getElementById('thumbs').innerHTML = thumbs();
  }
  stat.textContent = AD.images.length >= 5 ? 'وصلت للحد الأقصى (5 صور).' : '';
  f.value = '';
});

FORM.addplace = async (f, d) => {
  const btn = f.querySelector('button[type=submit]');
  if (AD.lat === '' || AD.lng === '') throw new Error('حدّد موقع المكان على الخريطة أو أدخل الإحداثيات');
  btn.disabled = true;
  try {
    await api('/my/places', { method: 'POST', body: { ...d, lat: AD.lat, lng: AD.lng, images: AD.images } });
    Object.assign(AD, { images: [], lat: '', lng: '', done: true });
    draw();
  } finally {
    btn.disabled = false;
  }
};

/* طلباتي وعروضي */
V.mine = async function mine() {
  if (!S.user) return loginGate('طلباتي');
  const [pl, of] = await Promise.all([api('/my/places'), api('/my/offers')]);
  const places = pl.items.map((x) => `<div class="box mine" style="padding:14px"><div class="row sp"><b>${esc(x.name)}</b>${pill(x.status)}</div><div class="mu">${T[x.type][0]} · ${esc(x.area)}</div>
    ${x.status === 'rejected' && x.reject_reason ? `<p class="err">سبب الرفض: ${esc(x.reject_reason)}</p>` : ''}
    <div class="row" style="margin-top:8px">${x.status === 'approved' ? `<a class="chip" href="#place-${x.id}">عرض</a>` : ''}<button class="chip" data-act="mdel" data-id="${x.id}">حذف</button></div>
    ${x.status === 'approved' ? `<details class="offer-form"><summary>➕ إضافة عرض</summary><form class="form" data-form="addoffer" data-id="${x.id}">
      <label>عنوان العرض<input name="title" required minlength="3" maxlength="150"></label>
      <label>التفاصيل<textarea name="details" maxlength="1000" rows="3"></textarea></label>
      <div class="row"><label style="flex:1">السعر / الخصم<input name="price_text" maxlength="60"></label><label style="flex:1">صالح حتى<input name="valid_until" type="date" dir="ltr"></label></div>
      <p class="err" role="alert"></p><button class="btn" type="submit">إرسال للمراجعة</button></form></details>` : ''}</div>`).join('');
  const offers = of.items.map((o) => `<div class="it"><div><b>${esc(o.title)}</b> ${pill(o.status)}<div class="mu">${esc(o.place_name)}${o.status === 'rejected' && o.reject_reason ? ` · سبب الرفض: ${esc(o.reject_reason)}` : ''}</div></div><button class="chip" data-act="model" data-id="${o.id}">حذف</button></div>`).join('');
  return bar('طلباتي وعروضي', 'prefs') + `<div class="pad" style="margin-bottom:12px"><a class="btn" href="#add">➕ إضافة مكان أو شركة</a></div>` +
    (places || empty('pin', 'لا توجد طلبات', 'أضف مكانك أو شركتك لتظهر للجميع بعد المراجعة.', '')) +
    (offers ? `<div class="gt">عروضي</div><div class="box">${offers}</div>` : '');
};
ACT.mdel = async (el) => { if (confirm('حذف هذا المكان؟')) { await api(`/my/places/${el.dataset.id}`, { method: 'DELETE' }); draw(); } };
ACT.model = async (el) => { await api(`/my/offers/${el.dataset.id}`, { method: 'DELETE' }); draw(); };
FORM.addoffer = async (f, d) => {
  await api(`/my/places/${f.dataset.id}/offers`, { method: 'POST', body: d });
  draw();
};
