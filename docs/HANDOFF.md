# حالة التسليم — ٢٠ ديسمبر ٢٠٢٦، ٨ مساءً

## خلص وشغال
- الكود كامل ومبني (`npm run build` ناجح) ومختبر على قاعدة Postgres حقيقية.
- `tests/e2e.mjs`: ١٦ اختبار، كلهم ناجحين (تذكرة → نداء → خدمة → إنهاء، انقطاع شباك، أولوية، تحويل).
- `tests/load-200.mjs` و`sim/build/loadgen`: ٢٠٠ طلب متزامن، صفر أرقام مكررة.
- EXPLAIN على ١٠٠٫٤٨٩ تذكرة: 0.19ms.
- الـWebSocket: تحديث مدفوع بعد إنشاء تذكرة (اختبار `tests/ws-check.mjs`).

## الواقف: مفيش وصول لـGitHub
الحساب `mhmd-moataaz` بيرفض تسجيل الدخول بكلمة السر («This account does not support password
sign-in»)، ومفيش جلسة محفوظة في المتصفح، والتوكن المحفوظ في الـVault بيخص LinkLens ومش بيتقرا كملف.
من غير دفع على GitHub مفيش ريبو، ومن غير ريبو مفيش نشر على Vercel أو Render.

## المطلوب منه (حاجة واحدة أساسًا)
1. **توكن GitHub** بصلاحية `repo` (Fine-grained: صلاحية Contents + Pull requests على ريبو `dawr`،
   أو Classic بـ`repo`)، يتحفظ في الـVault باسم «GitHub PAT for Dawr».
2. **Neon**: نقدر نعيد استخدام نفس مشروع LinkLens بقاعدة جديدة `dawr` — محتاجين `DATABASE_URL`
   الجديد (أو تأكيد إنه يستخدم نفس المشروع).
3. **Render**: حساب مجاني (تسجيل بـGitHub بضغطة) للسوكيتس — أو نوافق إننا نستخدم Vercel + polling
   بس، ونكتب في الريبو إن الـWebSocket على Render.

## بعد ما تتوفر
1. `git push` للريبو `dawr` (main + برانشات + PRs).
2. Vercel: استيراد الريبو + المتغيرات (`DATABASE_URL`, `SESSION_SECRET`, `CRON_SECRET`,
   `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_WS_URL`).
3. `psql "$DATABASE_URL" -f db/schema.sql` ثم `npm run db:seed` على Neon.
4. Render: خدمة من مجلد `ws`.
5. إعادة تشغيل الاختبارات على اللينك الحي (`node tests/load-200.mjs <live> 1 200`).

## ملفات مهمة
- `README.md` — نظرة عامة + حسابات الديمو.
- `docs/explain-ar.md` — الشرح بالعربي وأسئلة المناقشة (اللي بيقراه في الصبح).
- `docs/results.md` — كل الأرقام.
- `docs/deploy.md` — خطوات النشر.
- `docs/demo-script.md` — سيناريو فيديو الديمو.
- `docs/daily-updates.md` — رسايل المستجدات الأربعة سطور لكل يوم.
