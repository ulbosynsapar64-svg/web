# JobSpace — жұмыс іздеу порталы

JobSpace — жұмыс берушілер мен жұмыс іздеушілерге арналған Node.js веб-қосымшасы. Порталда вакансияларды қарауға және сүзуге, компаниялар мен резюмелерді көруге, өтініш жіберуге және өтініш күйін басқаруға болады.

## Мүмкіндіктері

- Вакансиялар, компаниялар, резюмелер және өтініштер үшін CRUD операциялары.
- SQLite дерекқоры, кестелер арасындағы байланыстар және SQL JOIN сұраныстары.
- Sequelize арқылы вакансияларды басқару; MongoDB арқылы пікірлер және MySQL арқылы қаралымдар журналын жүргізу мысалдары.
- Енгізу деректерін тексеру, сүзгілеу, JSON/XML API жауаптары және HTTP қателерін өңдеу.
- Тіркелу, кіру, сессия және рөлдер.
- JSON API тіркелуі мен кіруі, bcryptjs пароль хэші, JWT токені және admin/customer қолжетімділік шектеулері.

## Қолданылған технологиялар

- Node.js және Express
- EJS
- SQLite (`sqlite3`)
- Sequelize, Mongoose, MySQL2
- `express-validator`, `express-session`, `bcryptjs`

## Орнату және іске қосу

Node.js орнатылғанын тексеріп, жобаның бумасында орындаңыз:

```sh
npm install
node server.js
```

Сайт: <http://localhost:3000>

SQLite дерекқоры бірінші іске қосылғанда `jobspace.db` файлына жасалады. Егер `DB_FILE` берілсе, сол файлды қолданады. `job_portal.db` — жобаға қосылмайтын дерекқор файлы емес, репозиторийге кірмейді.

## Қауіпсіздікке қатысты орта айнымалылары

API токендері үшін тұрақты құпия кілттерді серверді іске қоспас бұрын орнатыңыз:

```sh
export JWT_SECRET='ұзын-кездейсоқ-құпия-мән'
export SESSION_SECRET='басқа-ұзын-кездейсоқ-құпия-мән'
export ADMIN_REGISTRATION_KEY='әкімшіге-арналған-құпия-мән'
node server.js
```

Admin аккаунтын API арқылы тіркеу кезінде `role: "admin"` және `adminKey` өрісіне `ADMIN_REGISTRATION_KEY` мәнін беру керек. Қарапайым тіркелу әдепкіде `customer` рөлін береді. Құпия мәндерді GitHub-қа немесе кодқа қоспаңыз.

MongoDB және MySQL мысалдарын пайдалану үшін қосымша:

```sh
export MONGO_URL='mongodb://localhost:27017/jobspace'
export MYSQL_URL='mysql://user:password@localhost:3306/jobspace'
```

Бұл екі дерекқор қосылмаса да, SQLite негізіндегі негізгі портал жұмыс істейді.

## Негізгі бет маршруттары

| Маршрут | Мақсаты |
| --- | --- |
| `/` | Басты бет және статистика |
| `/vacancies` | Вакансияларды қарау және сүзу |
| `/companies` | Компаниялар тізімі |
| `/resumes` | Резюмелер тізімі |
| `/applications` | Өтініштер және олардың күйлері |
| `/login` | Кіру және тіркелу беті |

## API маршруттары

### REST API

Негізгі API префиксі: `/api/v1`

- `GET /api/v1/health`
- `GET /api/v1/vacancies` — сүзгі және беттеу параметрлерін қабылдайды.
- `/api/v1/companies`, `/api/v1/resumes`, `/api/v1/applications` — тізім және CRUD маршруттары.
- `GET /api/v1/companies/:id/vacancies`
- `GET /api/v1/vacancies/:id/applications`

### Аутентификация API

- `POST /api/register` — `name`, `email`, `password`, optional `role` өрістерімен тіркелу.
- `POST /api/login` — кіру және Bearer JWT алу.
- `GET /api/profile` — `Authorization: Bearer <token>` тақырыбын талап етеді.
- `GET /api/resource` және `GET /api/resource/:id` — вакансия ресурстарын ашық оқу.
- `POST /api/resource`, `PUT /api/resource/:id`, `DELETE /api/resource/:id` — тек admin токенімен.

Толық сұраныс мысалдары: [AUTH_API.md](AUTH_API.md).

### Зертханалық API мысалдары

- `/api/v1/lab7/sequelize/vacancies` — Sequelize CRUD.
- `/api/v1/lab7/mongo/reviews` — MongoDB пікірлері (`MONGO_URL` керек).
- `/api/v1/lab7/mysql/views` — MySQL қаралымдары (`MYSQL_URL` керек).
- `/api/v1/lab8/errors` — қате кодтарының тізімі.
- `/api/v1/lab8` ішіндегі қорғалған POST/PATCH маршруттары Bearer JWT сұрайды.

## Жоба құрылымы

```text
server.js          Express сервері және бет маршруттары
database.js        SQLite схемасы, дерекқор сұраныстары және байланыстар
models.js          Sequelize модельдері
helpers.js         Валидация, JSON/XML жауаптары және қате өңдеу
auth-utils.js      Пароль хэші және SQLite аутентификация миграциясы
routes/            API маршруттары
views/             EJS беттері
```
