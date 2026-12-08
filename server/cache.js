'use strict';

// ذاكرة مؤقتة صغيرة داخل كل عملية (LRU مع انتهاء صلاحية) لتخفيف الضغط عن قاعدة البيانات
class TtlCache {
  constructor(max = 500) {
    this.max = max;
    this.map = new Map();
  }

  get(key) {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.exp < Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    this.map.delete(key); // تحديث الترتيب (الأحدث استخداماً)
    this.map.set(key, hit);
    return hit.value;
  }

  set(key, value, ttlMs) {
    if (ttlMs <= 0) return;
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value);
    this.map.set(key, { value, exp: Date.now() + ttlMs });
  }

  clear() {
    this.map.clear();
  }
}

module.exports = { TtlCache };
