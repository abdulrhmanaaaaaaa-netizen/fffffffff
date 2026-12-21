# مِسمع — تعلّم يبدأ بصوتك

مِسمع مساحة دراسة عربية RTL تحوّل شرح الطالب الصوتي إلى تفريغ قابل للتعديل، ثم إلى ملخص ونقاط مراجعة واختبار ومحادثة مع «نُبرة». الواجهة تبدأ بالدخول، والدروس والمكتبة لا تظهر قبل وجود جلسة صالحة.

## البنية بلا مكتبات

لا يحتاج الموقع إلى `package.json` أو `npm install` أو مكتبات JavaScript خارجية. ملفات الواجهة في الجذر: `index.html` و`styles.css` و`app.js`. ملفات `functions/` هي Cloudflare Pages Functions للتحليل والمحادثة وفحص الصحة. ملف `dev-server.mjs` يستخدم وحدات Node المدمجة للمعاينة والاختبارات المحلية فقط.

```text
index.html
styles.css
app.js
favicon.svg
assets/images/nubra.webp
functions/api/health.js
functions/api/lesson/analyze.js
functions/api/lesson/chat.js
build-pages.sh
_headers
_routes.json
wrangler.toml
supabase/migrations/
```

ينشئ `build-pages.sh` مجلد `dist/` من ملفات الموقع العامة المسموحة فقط؛ لا ينسخ ملفات التوثيق أو ترحيلات SQL إلى الموقع المنشور.

## معاينة واختبارات محلية

يتطلب خادم المعاينة Node.js 22 أو أحدث، من دون تثبيت حزم:

```bash
node --experimental-default-type=module --test tests/pages-functions.test.mjs
./build-pages.sh
node --experimental-default-type=module dev-server.mjs
```

ثم افتح العنوان المحلي على المنفذ `3000`. لإيقاف الخادم اضغط `Ctrl+C`. اختبارات Pages Functions تستبدل اتصالات Supabase وMonte ببيانات اختبار؛ لا تسجّل مستخدمًا ولا تكتب في قاعدة بيانات المالك. بناء `dist` يمكن إعادته في أي وقت.

## النشر على Cloudflare Pages من GitHub

لم يُنشر الموقع من هذا المشروع. عند الرغبة في تفعيله: من Cloudflare Dashboard أنشئ مشروع Pages جديدًا عبر **Connect to Git** واختر مستودع GitHub والفرع `main`. في إعدادات البناء اختر **None** كإطار العمل، واجعل جذر المشروع `/`، وأدخل:

- **Build command:** `sh build-pages.sh`
- **Build output directory:** `dist`

لا تضف أمر `npm install` أو `npm run build`. يتعرف Cloudflare Pages على مجلد `functions/` في جذر المستودع ويشغّل وظائفه على `/api/*`؛ أما الملفات الثابتة المنشورة فتأتي من `dist/`. ملف `wrangler.toml` يحفظ إعداد Pages، و`_routes.json` يقصر تشغيل الوظائف على API.

من إعدادات المشروع أضف متغيرَي Functions التاليين إذا أردت تجاوز القيم الافتراضية:

- `SUPABASE_URL` — عنوان مشروع Supabase.
- `SUPABASE_PUBLISHABLE_KEY` — مفتاح `publishable` العام، وليس `service_role`.

تستخدم الواجهة المتصفحَ مباشرةً للمصادقة وREST والتخزين؛ لذلك إذا بدّلت مشروع Supabase حدّث أيضًا العنوان والمفتاح العام أعلى `app.js`. لا تضف كلمة مرور قاعدة البيانات أو مفتاح `service_role` إلى GitHub أو إعدادات بناء الواجهة.

## إعداد Supabase قبل استخدام الحسابات والدروس

المشروع مضبوط على `macyepaqjhswsmzjidid`. قبل تجربة الحسابات أو حفظ الدروس، راجع ثم شغّل يدويًا وبالترتيب في SQL Editor للمشروع المقصود:

1. `supabase/migrations/001_voice_study.sql`
2. `supabase/migrations/002_profiles.sql`

لم أشغّل هذه الترحيلات على قاعدة المستخدم. سياسات RLS تقيد الدروس والرسائل والملف الشخصي وملفات الصوت بحساب صاحبها.

لـGoogle OAuth، فعّل Google من **Supabase → Authentication → Providers → Google** وأدخل بيانات OAuth التي يملكها صاحب المشروع. أضف رابط الإرجاع `https://<اسم-مشروع-pages>.pages.dev/auth/callback` إلى قائمة Redirect URLs في Supabase؛ بعد إعداد النطاق أضف أيضًا `https://<نطاقك>/auth/callback`، واجعل Site URL هو النطاق النهائي. لا تعتبر Google مفعّلًا قبل إكمال إعداد مزود Google؛ الإعداد المعروف في المشروع كان غير مفعّل.

## النطاق الفرعي

بعد إنشاء مشروع Pages، افتح **Custom domains** وأضف النطاق الفرعي الذي تملكه، مثل `study.example.com`، واتبع سجلات DNS التي يعرضها Cloudflare. إذا كان النطاق على Cloudflare DNS، يتم الربط والتحقق من لوحة Pages؛ لا يلزم إعداد خادم Express أو Docker أو قاعدة بيانات على Cloudflare. أضف عنوان النطاق النهائي إلى Redirect URLs في Supabase بعد التحقق.

مراجع الإعداد الرسمية: [ربط مستودع GitHub بـPages](https://developers.cloudflare.com/pages/get-started/git-integration/)، [Pages Functions](https://developers.cloudflare.com/pages/functions/)، [النطاقات المخصصة](https://developers.cloudflare.com/pages/configuration/custom-domains/)، [Google OAuth في Supabase](https://supabase.com/docs/guides/auth/social-login/auth-google)، [Redirect URLs في Supabase](https://supabase.com/docs/guides/auth/redirect-urls).

## الصوت والذكاء الاصطناعي والخصوصية

يسجل المتصفح الصوت عبر `MediaRecorder`، ويرفعه مؤقتًا إلى حاوية Supabase الخاصة، ثم ينشئ رابطًا موقّعًا قصير الصلاحية ويرسله إلى خدمة التفريغ `https://2b.exrproto.com/api/stt/public`. يتضمن `app.js` مفتاح STT العام الذي قدمه المالك (`free_bot_2026`) حسب طلبه؛ يمكن لزوار الموقع استخراجه، لذا ليس سرًا. يعتمد عمل التفريغ على قبول خدمة STT لطلبات CORS من النطاق المنشور وللرابط الموقّع ونوع التسجيل. يحاول الموقع حذف الملف بعد التفريغ، لكنه لا يضمن الحذف عند فشل الاتصال أو توقف المتصفح.

تتحقق Functions من جلسة Supabase قبل إرسال طلب التحليل أو المحادثة إلى واجهة Monte Dev المحددة في ملفات الوظائف. يُرسل نص الشرح وسؤال الطالب إلى المزود لمعالجته. لا يوجد مفتاح Gemini منفصل في المستودع. حد الطلبات الموجود داخل الذاكرة best-effort لكل isolate؛ لا يُعد حصة عالمية مضمونة بين كل نسخ Cloudflare.

## حدود هذا التسليم

لم أجرّب تسجيل Google خارجيًا لأن إعداد المزود يحتاج بيانات OAuth التي يملكها صاحب المشروع، ولم أشغّل ترحيلات Supabase أو أجرِ كتابات اختبارية على قاعدة المستخدم. كما لم أتحقق خارجيًا من CORS أو قبول صيغة الرابط لدى خدمة STT. لا يوجد نشر عام من هذه الخطوة.
