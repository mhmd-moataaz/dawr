# النشر

## 1) قاعدة البيانات — Neon
1. neon.tech → أنشئ مشروع (مجاني).
2. انسخ connection string (فيه `?sslmode=require`).
3. من جهازك:
```bash
DATABASE_URL="<neon url>" npm run db:init -- --reset
DATABASE_URL="<neon url>" npm run db:seed
```

## 2) الواجهة — Vercel
1. vercel.com → Add New Project → استورد ريبو `dawr` (Framework: Next.js).
2. Environment Variables:

| المتغير | القيمة |
| --- | --- |
| `DATABASE_URL` | connection string من Neon |
| `SESSION_SECRET` | نص عشوائي طويل |
| `CRON_SECRET` | نص عشوائي تاني |
| `NEXT_PUBLIC_APP_URL` | `https://<project>.vercel.app` |
| `NEXT_PUBLIC_WS_URL` | `wss://<render-service>.onrender.com/ws` |

3. Deploy. أي دفع على `main` بينشر تلقائي.

## 3) السوكيتس — Render
1. render.com → New → Web Service → اربط ريبو `dawr`.
2. Root Directory: `ws` · Build: `npm install` · Start: `node server.mjs`.
3. Environment: `APP_URL=https://<project>.vercel.app` و `PORT=10000` (Render بيحدد البورت بنفسه،
   سيب `process.env.PORT` زي ما هو).
4. بعد النشر، حط رابط الـWebSocket في `NEXT_PUBLIC_WS_URL` على Vercel وأعد النشر.

> ملاحظة: خطة Render المجانية بتنام بعد ١٥ دقيقة سكون. أول فتح بياخد ~٣٠ ثانية، وبعدها الشاشة
> بتشتغل عادي. لو الـWebSocket مش متاح، الواجهة بترجع لـpolling لوحدها.

## 4) المراقبة
- GitHub → Settings → Secrets: `DAWR_URL` و`CRON_SECRET`.
- الـworkflow `.github/workflows/sweep.yml` بينادي `/api/cron/sweep` كل دقيقتين.

## 5) تحقق بعد النشر
```bash
curl https://<project>.vercel.app/api/health
node tests/load-200.mjs https://<project>.vercel.app 1 200
node tests/e2e.mjs https://<project>.vercel.app
```
