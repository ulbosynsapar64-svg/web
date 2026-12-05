# Authentication API (№9–10 зертханасы)

API тіркелу және кіру JSON форматында жұмыс істейді. Қорғалған маршруттарға токенді `Authorization: Bearer <token>` тақырыбымен жіберіңіз.

## Орта айнымалылары

- `JWT_SECRET` — токенге қол қоюға арналған тұрақты, ұзын кездейсоқ құпия кілт. Орнатылмаса, `SESSION_SECRET` қолданылады; екеуі де жоқ кезде сервер іске қосылғанда кездейсоқ кілт жасалады, сондықтан қайта іске қосқанда бұрынғы токендер жарамсыз болады.
- `ADMIN_REGISTRATION_KEY` — admin аккаунтын тіркеуге арналған құпия кілт. Оны клиентке немесе репозиторийге салмаңыз.

Мысалы, серверді іске қоспас бұрын:

```sh
export JWT_SECRET='ұзын-кездейсоқ-құпия-мән'
export ADMIN_REGISTRATION_KEY='тек әкімші білетін-құпия-мән'
node server.js
```

## Маршруттар

### Тіркелу

`POST /api/register`

```json
{"name":"Aruzhan","email":"aruzhan@example.kz","password":"strong-pass-123"}
```

Рөлі көрсетілмесе, `customer` беріледі. `admin` тіркеу үшін body ішінде `role: "admin"` және дұрыс `adminKey` болуы керек. Пароль bcryptjs арқылы хэштеледі. Сәтті тіркелсе, `201 Created` қайтады.

### Кіру

`POST /api/login`

```json
{"email":"aruzhan@example.kz","password":"strong-pass-123"}
```

Дұрыс деректер үшін `200 OK` және 1 сағатқа жарамды JWT беріледі. Қате email немесе пароль үшін `401 Unauthorized` қайтады.

### Профиль

`GET /api/profile` — Bearer токен талап етеді; жарамды токен болмаса `401 Unauthorized`.

### Ресурс (жоба вакансиялары)

- `GET /api/resource` және `GET /api/resource/:id` — ашық.
- `POST /api/resource`, `PUT /api/resource/:id`, `DELETE /api/resource/:id` — тек `admin` токенімен.

Токені бар `customer` өзгерту әрекетін жасаса `403 Forbidden` алады. SQL сұраныстары параметрленген, вакансия өрістері ортақ валидация ережелерімен тексеріледі.

Қолданыстағы `/api/v1/lab8` қорғалған POST/PATCH маршруттары да `Authorization: Bearer <token>` тақырыбын пайдаланады. Веб кіруіне арналған `/login` және `/register` сессия маршруттары бұрынғыдай жұмыс істейді.
