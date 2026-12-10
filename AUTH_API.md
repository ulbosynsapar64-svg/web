# Authentication API

Негізгі құжаттама — Swagger UI: **`/api-docs`**. Қысқаша:

| Әрекет | Сұраныс |
| --- | --- |
| Тіркелу | `POST /auth/register` `{ "name", "email", "password" }` → 201 |
| Кіру | `POST /auth/login` `{ "email", "password" }` → 200 `{ token }` |
| Профиль | `GET /auth/me` + `Authorization: Bearer <token>` |
| Рөл тағайындау (admin) | `PATCH /auth/users/:id/role` `{ "role": "admin" \| "user" }` |

Рөлдер: `admin`, `user`. Admin тіркеу: `role: "admin"` + `adminKey` (= `ADMIN_REGISTRATION_KEY`).

Ескі (№9–10 зертханасы) `/api/register`, `/api/login`, `/api/profile`, `/api/resource` маршруттары үйлесімділік үшін сақталған; олар да жаңа JWT/RBAC логикасын қолданады (`customer` рөлі `user` болып өзгерді).
