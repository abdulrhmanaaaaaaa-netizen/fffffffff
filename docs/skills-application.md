# تطبيق المهارات الخمس في «مِسمع»

راجعت مصادر المهارات الرسمية قبل تنفيذ الواجهة. الأوامر التي أرسلها المستخدم لإضافة بعض الإضافات تخص Claude Code، لذلك لا أزعم تثبيت الإضافات أو تشغيل آلياتها داخل Manus. استُخدمت مبادئها المتاحة مباشرة في تخطيط المشروع وتنفيذه واختباره.

| المهارة | ما طُبّق في المشروع |
|---|---|
| [frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design) | اتجاه بصري محدد قبل التصميم، ثلاثة بدائل، لوحة ألوان وأدوار خطية وتخطيط RTL وعناصر توقيع وصوتيات وحالات إمكانية وصول؛ تجنّب نسخ لوحة فَهِّم الخضراء أو قالب لوحة SaaS. في شاشة الهاتف، تظهر نُبرة ضمن لوحة ترحيب علوية مدمجة دون تداخل مع النص أو النموذج. |
| [superpowers](https://github.com/obra/superpowers-marketplace) | سجل متطلبات ومعمارية أولًا؛ اختبارات سلوك للمسارات، تتضمن تقييم الإجابات الحرة والتحقق من مشاركة حد الاستخدام بين التحليل والتصحيح والمحادثة. أوامر marketplace/الإضافات مخصصة لـ Claude Code، لذا لم تُشغّل هنا. |
| [vercel-react-best-practices](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices) | تُطبّق مبادئ الأداء العامة المتوافقة مع JavaScript الحالي: تجنب العمل الزائد، إبطال الطلبات القديمة، وإبقاء وظائف العرض والحالة والطلبات واضحة؛ لا يُحوّل الموقع إلى React لمجرد أن المهارة موجهة إليه. |
| [supabase-postgres-best-practices](https://github.com/supabase/agent-skills/tree/main/skills/supabase-postgres-best-practices) | مخطط PostgreSQL محدد بالعلاقات والقيود، فهارس حسب استعلامات المالك، RLS على صفوف الطالب، سياسات مجلد تخزين لكل مستخدم، وعدم تضمين service_role في عميل المتصفح. |
| [webapp-testing](https://github.com/anthropics/skills/tree/main/skills/webapp-testing) | تشغيل نسخة الموقع، فحص استجابات HTTP لمسار التصحيح والملفات الثابتة، ولقطات شاشة الدخول على الحاسوب والهاتف؛ تبقى اختبارات الدخول والتسجيل الفعلية مرتبطة بمزود الحسابات وخدمة التفريغ. |

## مراجع المهارات الأصلية

- [Anthropic frontend-design](https://raw.githubusercontent.com/anthropics/skills/main/skills/frontend-design/SKILL.md)
- [Superpowers TDD](https://raw.githubusercontent.com/obra/superpowers/main/skills/test-driven-development/SKILL.md) و[التخطيط](https://raw.githubusercontent.com/obra/superpowers/main/skills/writing-plans/SKILL.md)
- [Vercel React best practices](https://raw.githubusercontent.com/vercel-labs/agent-skills/main/skills/react-best-practices/SKILL.md)
- [Supabase Postgres best practices](https://raw.githubusercontent.com/supabase/agent-skills/main/skills/supabase-postgres-best-practices/SKILL.md)
- [Anthropic webapp-testing](https://raw.githubusercontent.com/anthropics/skills/main/skills/webapp-testing/SKILL.md)

## حدود التحقق

الاختبارات المحلية تفحص منطق التطبيق والواجهة، لكنها لا تنشئ حساب Google أو قاعدة Supabase. يعتمد نجاح OAuth على إعداد مزود Google ونطاقات الرجوع في Supabase، ويعتمد الاتصال الصوتي على CORS وصيغة الصوت التي تقبلها خدمة STT. لا تُعد مفاتيح الخدمات الخارجية بيانات اعتماد موثقة لمجرد أن الواجهة أظهرت شاشة الاتصال. في تحقق 20 ديسمبر 2026 نجحت الاختبارات (7/7)، بما فيها فحص غياب حقل إدخال شرح الدرس مع الإبقاء على الإجابات الحرة في الاختبار، ونجح البناء الثابت وفحوص HTTP. لقطات شاشة الدخول السابقة على سطح المكتب (1280×800) والهاتف (390×844) أظهرت تخطيطًا متجاوبًا. لم يُختبر تسجيل الدخول أو Supabase أو اتصال حي بمزود Gemini/STT.


## مراجع التكامل الخارجي

- [شروط File Garden](https://filegarden.com/terms/) تمنع الرفع الآلي أو البرمجي وتوصي بخدمة تخزين كائنات مخصصة؛ لذلك يستخدم المشروع Supabase Storage.
- واجهة الذكاء الاصطناعي المعتمدة بناءً على طلب المالك: `https://api.nezuko-wa.web.id/api/ai/gemini-chat`؛ يرسل الخادم `prompt` و`lang` كحقول `FormData`، ويتوقع `success` و`reply`. مسار تصحيح الإجابة يتحقق من JSON الناتج ويعيد `correct` و`feedback` بعد التحقق من جلسة الطالب.
