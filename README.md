# دور · Dawr

> **النسخة الحية:** https://dawr-swart.vercel.app
> **الريبو:** https://github.com/mhmd-moataaz/dawr
> كلمة السر لكل حسابات الديمو: `Dawr12345`

منصة تشغيل الطوابير والخدمات في الوقت الحقيقي: تذكرة من الكشك أو من الموبايل، محرك جدولة
بالعدالة، شاشة عرض لحظية بالـWebSocket، كونسول موظف، لوحة مدير، ومكوّن C++ لقياس الأداء.

> **Real-time queue & service operations platform.** Tickets from a kiosk or a phone, a
> hand-written scheduler with priority + aging, a live WebSocket display with Arabic voice
> announcements, an employee console, analytics, and a C++ load generator / scheduler simulator.

---

## المحتويات

| الرابط | إيه اللي فيه |
| --- | --- |
| `/` | الصفحة الرئيسية + حالة الشبابيك الحية |
| `/kiosk` | الكشك: اختار الخدمة، خد تذكرة، QR للمتابعة |
| `/book` | حجز من الموبايل (اسم/موبايل/أولوية) |
| `/t/<token>` | صفحة متابعة التذكرة: الدور، الانتظار المتوقع، الحالة |
| `/display` | شاشة العرض: النداءات، التالي، نداء صوتي عربي |
| `/console` | كونسول الموظف: نداء، بدء، إنهاء، غياب، تحويل، إيقاف |
| `/admin` | لوحة الفرع: تحليلات، p95، الساعات، الشبابيك |

## حسابات الديمو

كلمة السر للكل: `Dawr12345` — وجرب اللينك الحي مباشرة:
`/kiosk` · `/book` · `/display` · `/console` · `/admin`

| الحساب | الدور |
| --- | --- |
| `student@dawr.app` | طالب |
| `employee@dawr.app` | موظف شباك 1 |
| `employee2@dawr.app` | موظف شباك 2 |
| `manager@dawr.app` | مدير فرع |
| `admin@dawr.app` | أدمن |

الفرع: **فرع جامعة الإسكندرية** — خدمات: A شؤون الطلاب، B العيادة، C المعامل، D المكتبة.

## المعمارية

```
الطالب/الكشك ─┐
              ├─ Next.js (App Router, API routes) ── Postgres (Neon)
الموظف ───────┤            │
              │            └── ws gateway (Node) ── WebSocket ── الشاشة/الموبايل
المدير ───────┘
```

- **Next.js 15** للواجهة وواجهات REST، TypeScript بدون أي ORM (SQL صريح عبر `pg`).
- **Postgres**: أرقام التذاكر من `dawr_next_number()` (upsert ذري) + قيد `unique` كضمان ثاني.
- **ws gateway**: خدمة Node صغيرة على Render تستمع لتغيّر الحالة وتبعت snapshot للشاشة والموبايل.
  الواجهة بترجع تلقائيًا لـ polling كل ٢.٥ ثانية لو الـWebSocket مش متاح.
- **C++**: `sim/loadgen.cpp` (حمل + p95 + كشف تكرار الأرقام) و`sim/scheduler_sim.cpp` (محاكاة السياسة).

## المحرك (src/lib/scoring.ts + src/lib/engine.ts)

```
score = priority + min(60, floor(wait / aging_window) * 10)
priority: عادي 0 · حالة خاصة 20 · عاجل 40
```

- **الاختيار**: أعلى score، ثم الأقدم، ثم أقل رقم.
- **النداء ذري**: `UPDATE ... WHERE id = $1 AND status = 'WAITING'` — لو خسر السباق يجرّب التالي،
  فمستحيل تذكرتين يتندوا على نفس الشباك.
- **الغياب**: تذكرة متندية ومبتدأتش خلال `no_show_grace_seconds` تتحول `NO_SHOW`، وتقدر ترجّعها
  للطابور بـ+10 أولوية.
- **التحويل**: التذكرة الأصلية `TRANSFERRED` وبتتولد تذكرة جديدة مرتبطة بها في الخدمة التانية.
- **heartbeat**: الشباك بيبعت كل ٥ ثواني. لو وقف ٢٥ ثانية، `sweep()` يفصله ويرجّع تذكرته للطابور
  **مرة واحدة** (الحالة نفسها هي القفل، فالسويب المتكرر آمن).

## التشغيل محليًا

```bash
npm install
cp .env.example .env          # اضبط DATABASE_URL و SESSION_SECRET

# قاعدة بيانات محلية بدون تثبيت Postgres (PGlite)
npm run db:local &            # يستمع على 127.0.0.1:55432

npm run db:init -- --reset    # ينشئ الجداول والدوال
npm run db:seed               # بيانات ديمو
npm run dev                   # http://localhost:3000

# الشاشة اللحظية (اختياري محليًا)
APP_URL=http://localhost:3000 PORT=4001 npm run ws
```

## الاختبارات

```bash
npm run test:unit                         # رياضيات الجدولة (بدون قاعدة بيانات)
node tests/load-200.mjs http://localhost:3000 1 200   # ٢٠٠ طلب متزامن → صفر تكرار
node tests/e2e.mjs                        # دورة كاملة + انقطاع شباك + أولوية + تحويل
node tests/ws-check.mjs                   # الـWebSocket بيبعت تحديث فعلي

cd sim && make
./build/scheduler_sim --tickets 20000 --counters 2
./build/loadgen --host 127.0.0.1 --port 3000 --service 1 --count 200 --concurrency 50
```

## النشر

- الواجهة: Vercel (مستورد من GitHub، النشر تلقائي عند الدفع).
- قاعدة البيانات: Neon (Postgres مجاني).
- السوكيتس: Render (خدمة Node مجانية، الجذر `ws/`).
- تفاصيل الخطوات في `docs/deploy.md`، وتشغيل لينكس (systemd + نسخ احتياطي) في `docs/ops.md`.
