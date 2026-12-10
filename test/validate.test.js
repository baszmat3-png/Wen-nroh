'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseRegister, parsePlace, parseSubmission, clampInt } = require('../server/validate');
const { TtlCache } = require('../server/cache');

test('تسجيل: يرفض بريداً وكلمة مرور غير صالحين', () => {
  const r = parseRegister({ name: 'أ', email: 'bad', password: '123' });
  assert.equal(r.errors.length, 3);
});

test('تسجيل: يقبل بيانات صحيحة ويوحّد البريد', () => {
  const r = parseRegister({ name: ' علي ', email: 'Ali@Example.COM ', password: '12345678' });
  assert.deepEqual(r.errors, []);
  assert.equal(r.value.email, 'ali@example.com');
  assert.equal(r.value.name, 'علي');
});

test('مكان: يتحقق من النوع والإحداثيات', () => {
  assert.ok(parsePlace({ name: 'مكان', area: 'بغداد', type: 'x', lat: 200, lng: 44, rating: 6 }).errors.length >= 3);
  const ok = parsePlace({ name: 'مكان', area: 'بغداد', type: 'p', lat: 33, lng: 44, rating: 4.46 });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.value.rating, 4.5);
});

test('مكان: التعديل الجزئي يتجاهل الحقول الغائبة', () => {
  const r = parsePlace({ active: true }, true);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(Object.keys(r.value), ['active']);
});

test('clampInt', () => {
  assert.equal(clampInt('abc', 5, 1, 10), 5);
  assert.equal(clampInt('99', 5, 1, 10), 10);
});

test('الذاكرة المؤقتة: انتهاء الصلاحية وحد الحجم', async () => {
  const c = new TtlCache(2);
  c.set('a', 1, 20); c.set('b', 2, 1000); c.set('c', 3, 1000);
  assert.equal(c.get('a'), undefined); // أُخرج بسبب الحد
  assert.equal(c.get('c'), 3);
  c.set('d', 4, 5);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(c.get('d'), undefined);
});

test('إضافة مكان: يرفض موقعاً خارج العراق', () => {
  const base = { name: 'مكان', area: 'x', type: 'p', description: 'وصف طويل جدا' };
  assert.deepEqual(parseSubmission({ ...base, lat: 33.3, lng: 44.4 }).errors, []);
  assert.ok(parseSubmission({ ...base, lat: 51.5, lng: -0.1 }).errors[0].includes('داخل العراق'));
});

test('الكتالوج: مفاتيح فريدة وإحداثيات داخل العراق', () => {
  const { CATALOG, validateCatalog } = require('../server/data/iraq-catalog');
  assert.deepEqual(validateCatalog(), []);
  assert.ok(CATALOG.length >= 95);
  assert.ok(validateCatalog([{ key: 'x', type: 'p', lat: 51.5, lng: -0.1 }]).length === 1);
});
