# نتائج القياس (مش كلام)

كل الأرقام دي من تشغيل حقيقي على نفس الكود (٢٠–٢٦ ديسمبر ٢٠٢٦)، وآخر قياس اتعمل على النسخة الحية
https://dawr-swart.vercel.app

## 1) ٢٠٠ طلب في نفس اللحظة — صفر تكرار

مولّد الحمل بـC++ (`sim/build/loadgen`)، ٢٠٠ طلب، ٥٠ في نفس اللحظة:

```
requests 200 | ok 200 | errors 0 | uniqueCodes 200 | duplicates 0
wallMs 1163 | rps 172
avg 273ms | p50 298ms | p95 347ms | p99 403ms | max 410ms
PASS: 200 requests, 0 duplicate ticket numbers
```

نفس الاختبار بـNode (`tests/load-200.mjs`) على ٢٠٠ طلب: `uniqueCodes 200 | uniqueNumbers 200 | duplicates 0`.

وأهم قياس: نفس الـ٢٠٠ طلب على Postgres مُدار (Neon) بعد دمج إنشاء التذكرة في جملة SQL واحدة
(رحلة شبكة واحدة بدل خمس):

```
requests 200 | ok 200 | errors 0 | uniqueCodes 200 | uniqueNumbers 200 | duplicates 0
wallMs 1567 | p50 1209ms | p95 1500ms | p99 1517ms
```

قبل التحسين كان ١٤٦ طلب بيفشلوا والـp95 ٣٢ ثانية — الفرق كله كان في عدد الرحلات.

## 2) EXPLAIN على ١٠٠ ألف تذكرة

```
tickets: 100,489 rows
Limit  (actual time=0.031..0.111 rows=50)
  ->  Index Scan using tickets_queue_idx on tickets  (actual time=0.028..0.068 rows=50)
        Index Cond: ((service_id = 1) AND (status = 'WAITING'::text))
Execution Time: 0.186 ms
```

المطلوب كان أقل من 50ms — النتيجة 0.19ms لأن الاستعلام ماشي على index واحد
`(service_id, status, priority desc, created_at)`.

## 3) محاكي الجدولة — ٢٠ ألف تذكرة، شباكين، ٧٥% تحميل

```
FIFO (no priority)
  urgent  avg 199s | max 1856s
  normal  avg 189s | max 2239s | over 30 min: 22
Priority only (no aging)
  urgent  avg 54s  | max 502s
  normal  avg 226s | max 3076s | over 30 min: 91
Priority + aging (Dawr)
  urgent  avg 59s  | max 1085s
  normal  avg 217s | max 2421s | over 30 min: 48
```

القراءة: الأولوية لوحدها بتسرّع العاجل (199s → 54s) بس بتجوّع العادي (22 → 91 واحد استنى أكتر من
نص ساعة، وأقصى انتظار 3076s). مع الـaging العاجل فضل سريع (59s) والتجويع اتقل للنص (48)، وأقصى
انتظار نزل من 3076s لـ2421s.

## 4) انقطاع شباك

`tests/e2e.mjs` بيسيب الشباك من غير heartbeat ٣٠ ثانية، وبعدها بينادي sweep مرتين:

```
PASS  ticket requeued once
PASS  second sweep is a no-op
PASS  ticket is back in the waiting list
```

## 5) الـWebSocket

`tests/ws-check.mjs`: snapshot أولي عند الاشتراك، وبعد إنشاء تذكرة جديدة وصل تحديث مدفوع في أقل من ثانيتين.


## 6) على النسخة الحية (٢٦ ديسمبر)

```
POST https://dawr-swart.vercel.app/api/tickets  ×200 متزامن
ok 200 | errors 0 | uniqueNumbers 200 | duplicates 0
p50 1.31s | p95 1.53s | p99 1.55s
```

واختبار end-to-end على نفس اللينك: 16/16 ناجح (تذكرة → نداء → خدمة → إنهاء، انقطاع شباك، أولوية، تحويل).
