# JobSpace — қауіпсіз REST API (СӨЖ №2)

JobSpace — жұмыс іздеу порталы. Бұл нұсқада бірінші СӨЖ-дегі REST API толыққанды веб-қызметке дейін кеңейтілді:
**JWT аутентификациясы**, **рөлдерге негізделген қолжетімділік (RBAC)**, **сыртқы API интеграциясы**, **Swagger/OpenAPI құжаттамасы**, **автотесттер + Postman коллекциясы** және **бұлтқа орналастыру** (Render).

- 🌐 Жарияланған қызмет: `https://<сіздің-қызмет>.onrender.com`
- 📖 Swagger UI: `https://<сіздің-қызмет>.onrender.com/api-docs`
- 🧪 Postman коллекциясы: [`postman/JobSpace-SRS2.postman_collection.json`](postman/JobSpace-SRS2.postman_collection.json)

## Технологиялар

Node.js ≥ 18, Express 5, SQLite (`sqlite3`), `jsonwebtoken`, `bcryptjs`, `express-validator`, `swagger-ui-express`, EJS (веб-бөлім). Сыртқы API — [open.er-api.com](https://www.exchangerate-api.com/docs/free) (валюта бағамдары, кілт қажет емес).

## Жергілікті іске қосу

```sh
npm install
cp .env.example .env      # және JWT_SECRET, ADMIN_REGISTRATION_KEY мәндерін толтырыңыз
npm start                 # http://localhost:3000   |   Swagger: http://localhost:3000/api-docs
npm test                  # 13 автотест (сыртқы API mock-серверге ауыстырылады)
```

## Environment Variables

| Айнымалы | Міндетті | Сипаттама |
| --- | --- | --- |
| `JWT_SECRET` | production-да **иә** | JWT қол қою кілті (`openssl rand -hex 32`) |
| `SESSION_SECRET` | жоқ | Веб-сессия кілті |
| `ADMIN_REGISTRATION_KEY` | admin тіркеу үшін | `POST /auth/register` кезінде `adminKey` өрісі осыған тең болуы керек |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | жоқ | Берілсе, сервер қосылғанда бірінші admin автоматты жасалады |
| `JWT_EXPIRES_IN` | жоқ | Токен мерзімі (әдепкі `1h`) |
| `EXCHANGE_API_URL` | жоқ | Сыртқы API адресі (әдепкі `https://open.er-api.com/v6/latest`) |
| `EXTERNAL_TIMEOUT_MS` | жоқ | Сыртқы сұраныс таймауты (әдепкі 5000) |
| `EXCHANGE_CACHE_TTL_SECONDS` | жоқ | Бағам кэші (әдепкі 300) |
| `DB_FILE` | жоқ | SQLite файлы (әдепкі `./jobspace.db`) |
| `PORT` | жоқ | Порт (Render өзі береді) |

> Құпия мәндер тек Environment Variables арқылы беріледі; `.env` файлы `.gitignore`-да тұр.

## Аутентификация (JWT)

1. `POST /auth/register` — `name`, `email`, `password` (8–72 таңба). Пароль **bcrypt** (12 раунд) арқылы хэштеліп сақталады. Әдепкі рөл — `user`.
2. `POST /auth/login` — email + пароль → `{ token, tokenType: "Bearer", expiresIn }`.
3. Қорғалған маршруттарға `Authorization: Bearer <token>` тақырыбын жіберіңіз.

Токен жоқ, қолтаңбасы жарамсыз немесе мерзімі өткен болса — **401**. Рөл токеннен емес, әр сұраныста дерекқордан тексеріледі (рөл өзгерсе, ескі токен бірден күшін жояды).

`admin` рөлін алу үшін: `{"role":"admin","adminKey":"<ADMIN_REGISTRATION_KEY>"}`. Кейін admin басқа пайдаланушыға рөл тағайындай алады: `PATCH /auth/users/:id/role` `{ "role": "admin" | "user" }`.

## Рөлдер және қолжетімділік (RBAC)

| Ресурс / әрекет | Қонақ (токенсіз) | `user` | `admin` |
| --- | --- | --- | --- |
| `GET /vacancies`, `/vacancies/:id`, `/companies`, `/companies/:id` | ✅ | ✅ | ✅ |
| `GET /users` (тізім), `POST /users`, `PATCH /auth/users/:id/role` | ❌ 401 | ❌ 403 | ✅ |
| `GET/PUT/DELETE /users/:id` | ❌ 401 | тек өзі | ✅ барлығы |
| Компания: `POST/PUT/DELETE /companies` | ❌ 401 | тек өз компаниясы | ✅ |
| Вакансия: `POST/PUT/DELETE /vacancies` | ❌ 401 | тек өз компаниясының | ✅ |
| Резюме: `GET/POST/PUT/DELETE /resumes` | ❌ 401 | тек өз резюмесі | ✅ барлығы |
| Өтініш: `GET /applications`, `GET /applications/:id` | ❌ 401 | өзі жіберген + өз компаниясына келген | ✅ барлығы |
| Өтініш жіберу `POST /applications` | ❌ 401 | тек өз резюмесімен | ✅ |
| Өтініш статусы `PATCH /applications/:id/status` | ❌ 401 | тек вакансия компаниясының иесі | ✅ |
| `/api/v1/external/*`, `/vacancies/:id/salary` | ❌ 401 | ✅ | ✅ |

Рұқсаты жоқ жағдайда **403 Forbidden** қайтады. `passwordHash` ешбір API жауабында көрсетілмейді.

## Сыртқы сервиспен интеграция

- `GET /api/v1/external/exchange-rates?base=KZT&symbols=USD,EUR,RUB` — сыртқы API-дан бағамдар.
- `GET /api/v1/vacancies/:id/salary?currencies=USD,EUR` — өз дерекқорыңыздағы вакансия жалақысын (KZT) сыртқы бағам бойынша аударады.

Сыртқы қызмет істемесе, API құлап қалмайды, түсінікті қате қайтарады: **503** (қосылу мүмкін емес), **504** (таймаут), **502** (жарамсыз жауап/HTTP қате).

## API құжаттамасы

Swagger UI: **`/api-docs`** (JSON: `/api-docs.json`). Барлық endpoint, параметрлер, Request/Response мысалдары және HTTP кодтары сипатталған. Токен алғаннан кейін **Authorize** батырмасын басып, токенді енгізіңіз — қорғалған сұраныстарды тікелей браузерден жібере аласыз.

## Тестілеу

- **Автотесттер:** `npm test` — тіркелу/кіру, 401/403/404/400/409/500, иелік ережелері, сыртқы API қателері (502/503/504).
- **Postman:** `postman/JobSpace-SRS2.postman_collection.json` файлын импорттаңыз, `baseUrl` (мысалы Render URL) және `adminKey` (серверде орнатылған `ADMIN_REGISTRATION_KEY`) айнымалыларын өзгертіп, **Run collection** басыңыз. 55 сұраныс, 74 тексеру; әр іске қосуда бірегей email-дер (`runId`) қолданылады.

## Render-ге орналастыру

1. Жобаны GitHub-қа жүктеңіз (`git push`). `.env`, `*.db`, `node_modules` git-ке кірмейді.
2. [render.com](https://render.com) → **New + → Web Service** → репозиторийді таңдаңыз. (Немесе **New + → Blueprint** — `render.yaml` автоматты оқылады.)
3. Параметрлер: Runtime **Node**, Build Command `npm install`, Start Command `npm start`, Health Check Path `/api/v1/health`.
4. **Environment** бөлімінде қосыңыз: `NODE_ENV=production`, `JWT_SECRET`, `SESSION_SECRET`, `ADMIN_REGISTRATION_KEY` (және қалауыңызша `ADMIN_EMAIL`, `ADMIN_PASSWORD`).
5. **Deploy** → бірнеше минуттан кейін `https://<атау>.onrender.com/api-docs` ашылады.

> ⚠️ Render-дің тегін жоспарында файлдық жүйе уақытша: қызмет қайта қосылғанда SQLite файлы тазарады да, демо деректер қайта жасалады. Деректер сақталуы керек болса, Render Disk қосып `DB_FILE=/var/data/jobspace.db` беріңіз.

## Негізгі бет маршруттары (веб-интерфейс)

`/` басты бет, `/vacancies`, `/companies`, `/resumes`, `/applications`, `/login` — сессиямен қорғалған EJS беттері (өзгеріссіз).

## Жоба құрылымы

```text
server.js              Express сервері, Swagger, маршруттарды жалғау
config.js              JWT құпия кілті, мерзімі
middleware/auth.js     JWT құру/тексеру, authenticate, authorize(...roles)
routes/auth-api.js     /auth/register, /auth/login, /auth/me, рөл тағайындау
routes/api.js          /api/v1 CRUD: RBAC + иелік (ownership) тексерулері
routes/external.js     Сыртқы API интеграциясы (валюта бағамдары)
services/exchangeRates.js  Сыртқы сұраныс, таймаут, кэш, қателерді өңдеу
docs/openapi.js        OpenAPI 3.0 спецификациясы
tests/api.test.js      Автоматты тесттер (node:test)
postman/               Postman коллекциясы
database.js, helpers.js, models.js, auth-utils.js, routes/lab7.js, routes/lab8.js, views/   Алдыңғы жұмыстар
```
