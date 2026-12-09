'use strict';

/* آخر الأخبار: أخبار وأسئلة وعروض ينشرها المستخدمون، مع تعليقات وإعجاب */
const N = { kind: '', items: [], next: null, openC: {}, compose: false, img: null };
const KINDS = { news: '📰 خبر', question: '❓ سؤال', offer: '🏷️ عرض' };

const canDelete = (p) => S.user && (S.user.id === p.author_id || S.user.role === 'admin');

const postHtml = (p) => `<article class="post" data-post="${p.id}">
  <div class="row sp"><span class="kind k-${esc(p.kind)}">${KINDS[p.kind] || ''}</span><small class="mu">${esc(p.author)} · ${ago(p.created_at)}</small></div>
  <h3 class="pt">${esc(p.title)}</h3><p class="pb">${esc(p.body)}</p>
  ${p.image ? `<img class="pimg" src="${imgUrl(p.image)}" alt="" loading="lazy">` : ''}
  <div class="row pact">
    <button class="act ${p.liked ? 'on' : ''}" data-act="nlike" data-id="${p.id}" aria-label="إعجاب">${ic('heart')}<span>${p.likes}</span></button>
    <button class="act" data-act="ncomments" data-id="${p.id}" aria-label="التعليقات">${ic('chat')}<span>${p.comments}</span></button>
    ${canDelete(p) ? `<button class="act del" data-act="npdel" data-id="${p.id}">حذف</button>` : ''}
  </div><div class="cm" id="c-${p.id}"></div></article>`;

const composeHtml = () => (S.user
  ? `<div class="box" style="padding:14px">${N.compose
    ? `<form class="form" data-form="post"><label>النوع<select name="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
       <label>العنوان<input name="title" required minlength="3" maxlength="150"></label>
       <label>النص<textarea name="body" required minlength="3" maxlength="3000" rows="4"></textarea></label>
       <div class="row"><label class="filebtn">📷 صورة<input type="file" accept="image/*" data-file="post" hidden></label><span id="pimgs" class="mu"></span></div>
       <p class="err" role="alert"></p><div class="row"><button class="btn" type="submit">نشر</button><button class="chip" type="button" data-act="ncompose">إلغاء</button></div></form>`
    : `<button class="out" style="width:100%;margin:0" data-act="ncompose">✍️ شارك خبراً أو سؤالاً أو عرضاً</button>`}</div>`
  : `<p class="pad mu" style="margin:12px 0">${'<a class="lnk" href="#login">سجّل الدخول</a> لتنشر وتعلّق وتعجب بالمنشورات.'}</p>`);

async function loadFeed(more) {
  const q = new URLSearchParams({ limit: '15' });
  if (N.kind) q.set('kind', N.kind);
  if (more && N.next) q.set('before', N.next);
  const r = await api(`/posts?${q}`, { auth: !!S.token });
  N.items = more ? [...N.items, ...r.items] : r.items;
  N.next = r.next;
}

V.news = async function news() {
  await loadFeed(false);
  const chip = (k, t) => `<button class="chip ${N.kind === k ? 'on' : ''}" data-act="nkind" data-k="${k}">${t}</button>`;
  return bar('آخر الأخبار') + `<div class="scroll">${chip('', '▦ الكل')}${Object.entries(KINDS).map(([k, v]) => chip(k, v)).join('')}</div>` + composeHtml() +
    `<div id="feed">${N.items.length ? N.items.map(postHtml).join('') : empty('news', 'لا توجد منشورات بعد', 'كن أول من ينشر خبراً أو سؤالاً.', '')}</div>` +
    (N.next ? '<button class="out" data-act="nmore">عرض المزيد</button>' : '');
};

const needLogin = () => { location.hash = 'login'; };
const postEl = (id) => document.querySelector(`[data-post="${id}"]`);

ACT.nkind = (el) => { N.kind = el.dataset.k; draw(); };
ACT.ncompose = () => { N.compose = !N.compose; N.img = null; draw(); };
ACT.nmore = async () => {
  await loadFeed(true);
  document.getElementById('feed').innerHTML = N.items.map(postHtml).join('');
  const b = document.querySelector('[data-act=nmore]');
  if (b && !N.next) b.remove();
};
ACT.nlike = async (el) => {
  if (!S.token) return needLogin();
  const id = el.dataset.id;
  const was = el.classList.contains('on');
  const r = await api(`/posts/${id}/like`, { method: was ? 'DELETE' : 'PUT' });
  el.classList.toggle('on', r.liked);
  el.querySelector('span').textContent = r.likes;
};
ACT.npdel = async (el) => {
  if (!confirm('حذف المنشور؟')) return;
  await api(`/posts/${el.dataset.id}`, { method: 'DELETE' });
  postEl(el.dataset.id)?.remove();
};

const commentHtml = (c) => `<div class="cmt" data-cid="${c.id}"><b>${esc(c.author)}</b> <small class="mu">${ago(c.created_at)}</small>${S.user && (S.user.id === c.author_id || S.user.role === 'admin') ? ` <button class="lnk" data-act="ncdel" data-id="${c.id}">حذف</button>` : ''}<p>${esc(c.body)}</p></div>`;

ACT.ncomments = async (el) => {
  const id = el.dataset.id;
  const box = document.getElementById(`c-${id}`);
  if (N.openC[id]) { N.openC[id] = false; box.innerHTML = ''; return; }
  N.openC[id] = true;
  box.innerHTML = '<small class="mu">جارٍ التحميل…</small>';
  const { items } = await api(`/posts/${id}/comments`, { auth: false });
  box.innerHTML = `<div class="cl">${items.map(commentHtml).join('') || '<small class="mu">لا توجد تعليقات.</small>'}</div>` +
    (S.user ? `<form class="row cform" data-form="comment" data-id="${id}"><input name="body" required maxlength="1000" placeholder="اكتب تعليقاً…" autocomplete="off"><button class="btn" type="submit" style="padding:10px 16px">إرسال</button></form><p class="err" role="alert"></p>`
      : '<small class="mu"><a class="lnk" href="#login">سجّل الدخول</a> للتعليق.</small>');
};
ACT.ncdel = async (el) => {
  await api(`/posts/comments/${el.dataset.id}`, { method: 'DELETE' });
  el.closest('.cmt')?.remove();
};

FORM.comment = async (f, d) => {
  const id = f.dataset.id;
  const c = await api(`/posts/${id}/comments`, { method: 'POST', body: { body: d.body } });
  const list = document.querySelector(`#c-${id} .cl`);
  list.querySelector(':scope > small')?.remove();
  list.insertAdjacentHTML('beforeend', commentHtml(c));
  f.reset();
  const cnt = postEl(id)?.querySelector('[data-act=ncomments] span');
  if (cnt) cnt.textContent = String(+cnt.textContent + 1);
};

FORM.post = async (f, d) => {
  const btn = f.querySelector('button[type=submit]');
  btn.disabled = true;
  try {
    await api('/posts', { method: 'POST', body: { kind: d.kind, title: d.title, body: d.body, image: N.img } });
    N.compose = false; N.img = null;
    draw();
  } finally {
    btn.disabled = false;
  }
};

document.addEventListener('change', async (e) => {
  const f = e.target.closest('[data-file="post"]');
  if (!f || !f.files[0]) return;
  const out = document.getElementById('pimgs');
  out.textContent = 'جارٍ رفع الصورة…';
  try { N.img = await uploadImage(f.files[0]); out.textContent = '✅ تم إرفاق الصورة'; } catch (err) { out.textContent = err.message; }
});
