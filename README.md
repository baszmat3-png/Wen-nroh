# وين نروح؟ — دليل سياحي عراقي

واجهة ويب عربية (RTL) + API مبني على **Node.js / Express / PostgreSQL**، جاهز للنشر على Render.

## المعمارية

```
المتصفح ──► Express (public/ + /api) ──► PostgreSQL
```

- **الواجهة**: `public/` (HTML/CSS/JS بدون أدوات بناء). تتصل بالـ API وتعمل كذلك عند عدم توفر Mapbox (خريطة دبابيس بديلة).
- **API**: `server/` — أماكن، تسجيل/دخول (JWT)، مفضلة لكل مستخدم، لوحة إدارة.
- **قاعدة البيانات**: ترحيلات SQL في `migrations/` تُطبَّق تلقائياً عند بدء الخادم، مع بيانات أولية.

### التحمّل لعدد كبير من المستخدمين
- خادم بلا حالة (JWT) فيمكن تشغيل عدة نسخ خلف موازن الحمل.
- وضع **cluster** عبر `WEB_CONCURRENCY` لاستخدام كل أنوية المعالج.
- Pool اتصالات PostgreSQL محدود (`PG_POOL_MAX` لكل عملية) مع مهلة للاستعلامات.
- فهارس على النوع والتقييم والبحث (`pg_trgm`)، وترقيم صفحات (`limit/offset`، حد أقصى 100).
- ذاكرة مؤقتة قصيرة لقوائم الأماكن + `Cache-Control` + ضغط gzip + تخزين طويل للصور.
- تحديد معدّل الطلبات لكل IP (عام وأشد لتسجيل الدخول)، وإغلاق سلس عند الإيقاف.
- أمان: helmet مع CSP، تجزئة كلمات المرور بـ scrypt، تحقق من كل المدخلات، استعلامات مُهيّأة (parameterized).

> ملاحظة: الذاكرة المؤقتة داخل كل عملية، فقد يتأخر ظهور تعديل المشرف حتى `CACHE_TTL_SECONDS` (30 ثانية افتراضياً) في العمليات الأخرى. للأحمال الكبيرة جداً أضف Redis لاحقاً.

## التشغيل محلياً

```bash
cp .env.example .env        # عدّل DATABASE_URL و JWT_SECRET
npm install
npm run dev                 # http://localhost:3000
npm test
```

## النشر على Render

1. ارفع المستودع إلى GitHub (موجود).
2. في Render: **New > Blueprint** واختر المستودع. يقرأ `render.yaml` وينشئ الخدمة وقاعدة البيانات.
3. من لوحة الخدمة أضف المتغيرات السرية: `MAPBOX_TOKEN` (اختياري)، `ADMIN_EMAIL`، `ADMIN_PASSWORD`.
4. للأحمال الأكبر: ارفع خطة الخدمة وزِد `WEB_CONCURRENCY` وخطة قاعدة البيانات (الخطة المجانية تتوقف وتُحدّ).

أو بـ Docker: `docker build -t wain-nrooh . && docker run -p 3000:3000 --env-file .env wain-nrooh`.

## الخطة المجانية في Render

الإعداد الافتراضي في `render.yaml` يعمل على الخطة المجانية، مع هذه القيود من Render نفسه:

- **النوم:** الخدمة المجانية تنام بعد 15 دقيقة بلا زيارات، وأول طلب بعدها يستغرق نحو دقيقة.
- **قاعدة البيانات المجانية تنتهي بعد 30 يوماً**، ثم تُحذف إن لم تُرقَّ إلى خطة مدفوعة. خذ نسخة احتياطية قبل ذلك. ويسمح Render بقاعدة مجانية واحدة لكل حساب.
- **الذاكرة 512MB:** لذلك `WEB_CONCURRENCY=1` و`PG_POOL_MAX=5`. لا ترفعهما إلا مع خطة أكبر.
- حد الحساب المجاني 25 خدمة.

## واجهة API

| المسار | الوصف |
|---|---|
| `GET /api/health` | فحص الصحة والاتصال بقاعدة البيانات |
| `GET /api/config` | إعدادات عامة (مفتاح Mapbox العام) |
| `GET /api/places?type=&q=&sort=rating_desc\|rating_asc\|distance&lat=&lng=&featured=1&ids=1,2&limit=&offset=` | قائمة الأماكن |
| `GET /api/places/:id` | مكان واحد |
| `POST /api/auth/register` · `POST /api/auth/login` · `GET /api/auth/me` | الحساب |
| `GET /api/favorites` · `PUT/DELETE /api/favorites/:placeId` · `POST /api/favorites/merge` | المفضلة (يلزم توكن) |
| `GET /api/admin/stats` · `GET/POST /api/admin/places` · `PUT/DELETE /api/admin/places/:id` | الإدارة (مشرف فقط) |

الأنواع: `r` مطعم، `h` فندق، `p` مكان سياحي، `c` شركة سياحة، `a` شركة طيران.

## الأسرار
لا تضع مفاتيح أو كلمات مرور في المستودع. استخدم متغيرات البيئة (انظر `.env.example`). مفتاح Mapbox يُقدَّم من الخادم عبر `/api/config`؛ قيّده بنطاق موقعك من لوحة Mapbox.
