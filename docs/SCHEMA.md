# Biobank — Схема данных

## Таблицы БД (PostgreSQL)

### samples
| Поле | Тип | Описание |
|------|-----|----------|
| id | uuid PK | |
| project | text | Название проекта (campaign) |
| biomaterial_type | text | Тип биоматериала |
| aliquot_number | text | Код аликвоты |
| rack_position | text? | Позиция в штативе |
| stand | text? | Код штатива (legacy) |
| stand_id | uuid? | FK на stands |
| cell | text? | |
| shelf | text? | |
| rack | text? | |
| biobank_storage | text? | Сегмент хранения |
| temperature | int? | Температура хранения |
| location | text? | Локация |
| status | text | stored/in_use/transferred/disposed |
| created_at | timestamp | |
| updated_at | timestamp | |

### projects
| Поле | Тип | Описание |
|------|-----|----------|
| id | uuid PK | |
| campaign | text UNIQUE | Код проекта |
| description | text? | |
| author | text? | Автор/ответственный |
| created_at | timestamp | |
| updated_at | timestamp | |

### locations
| Поле | Тип | Описание |
|------|-----|----------|
| id | uuid PK | |
| name | text UNIQUE | |
| description | text? | |
| created_at | timestamp | |
| updated_at | timestamp | |

### statuses
| Поле | Тип | Описание |
|------|-----|----------|
| id | uuid PK | |
| name | text UNIQUE | stored/in_use/transferred/disposed/pending |
| description | text? | |
| created_at | timestamp | |
| updated_at | timestamp | |

### biomaterials
| Поле | Тип | Описание |
|------|-----|----------|
| id | uuid PK | |
| name | text UNIQUE | |
| description | text? | |
| created_at | timestamp | |
| updated_at | timestamp | |

### stands
| Поле | Тип | Описание |
|------|-----|----------|
| id | uuid PK | |
| barcode | text UNIQUE | |
| capacity | int | default 48 |
| current_count | int | default 0 |
| location | text? | |
| notes | text? | |
| created_at | timestamp | |
| updated_at | timestamp | |

### transfers
| Поле | Тип | Описание |
|------|-----|----------|
| id | uuid PK | |
| sample_id | uuid | FK |
| from_lab | text | |
| to_lab | text | |
| transfer_date | timestamp | |
| status | text | pending/completed/cancelled |
| notes | text? | |
| initiated_by | text | username |
| created_at | timestamp | |
| updated_at | timestamp | |

### action_logs
| Поле | Тип | Описание |
|------|-----|----------|
| id | uuid PK | |
| username | text | Кто выполнил |
| role | text | Роль на момент действия |
| action | text | login/create/update/delete/view |
| entity_type | text | sample/project/user/etc |
| entity_id | uuid? | ID затронутой сущности |
| details | jsonb? | Доп. данные |
| created_at | timestamp | |

---

## API Endpoints

### Auth
- `POST /auth/login` → `{ token, user: { username, role } }`
- `GET /auth/me` → `{ username, role }`

### Samples
- `GET /samples` → `{ data, total, limit, offset }`
- `GET /samples/:id`
- `POST /samples`
- `POST /samples/bulk`
- `PATCH /samples/:id`
- `DELETE /samples/:id`

### Projects
- `GET /projects` → `{ data, total, limit, offset }`
- `GET /projects/:id`
- `GET /projects/:id/samples`
- `POST /projects`
- `PATCH /projects/:id`
- `DELETE /projects/:id`

### Locations / Statuses / Biomaterials / Stands
- `GET /[entity]` — список с пагинацией
- `GET /[entity]/:id` — по ID

### Profile
- `GET /profile/actions` → `{ data: ActionLog[], total, limit, offset }`

### Transfers
- `GET /transfers`
- `POST /transfers`
- `PATCH /transfers/:id`

---

## Frontend → Backend связь

```
apps/web/src/lib/api/
├── client.ts        # ApiClient с JWT auth
├── auth.ts          # authApi.login(), getCurrentUser()
├── samples.ts       # samplesApi.getAll(), create(), etc
├── projects.ts      # projectsApi
├── locations.ts     # locationsApi
├── statuses.ts      # statusesApi
├── biomaterials.ts  # biomaterialsApi
└── profile.ts       # profileApi.getActions()
```

Все API используют `apiClient` который:
1. Берёт токен из `localStorage`
2. Добавляет `Authorization: Bearer <token>`
3. При 401 — очищает токен, редирект на /login

---

## ⚠️ Проблемы и несоответствия

### 1. Дублирование типов
**Где:** `packages/types/` vs `apps/web/src/lib/api/*.ts`

Frontend определяет свои интерфейсы (`BackendSample`, `BackendProject`) вместо использования `@biobank/types`.

**Решение:** Добавить `@biobank/types` в зависимости web, импортировать общие типы.

### 2. @biobank/types не подключён к web
**Где:** `apps/web/package.json`

Пакет types не в dependencies. При попытке импорта — TS ошибка.

**Решение:**
```bash
pnpm --filter @biobank/web add @biobank/types@workspace:*
```

### 3. Несогласованность Sample.status
**Backend schema:** `text().default('stored')` — любая строка
**packages/types:** `'stored' | 'in_use' | 'transferred' | 'disposed'` — enum
**Frontend API:** `string | null`

**Решение:** Использовать единый enum везде.

### 4. Связь samples → projects через текст
**Проблема:** `samples.project` = текстовое поле = `projects.campaign`

Нет FK, нет referential integrity. При переименовании campaign — связь ломается.

**Решение (опционально):** Добавить `project_id: uuid` FK, мигрировать данные.

### 5. Дублирование stand / stand_id
**Проблема:** В samples есть и `stand` (текст) и `stand_id` (uuid FK)

**Решение:** Мигрировать на stand_id, убрать текстовое поле.

### 6. statuses таблица не используется
**Проблема:** Есть таблица statuses, но samples.status — просто текст.

**Решение:** Либо убрать таблицу, либо сделать FK и валидацию.

### 7. locations таблица не используется полностью
**Проблема:** samples.location — текст, не FK на locations.id

Аналогично со stands.location.

---

## Рекомендации

1. **Унифицировать типы** — один источник правды в `@biobank/types`
2. **Добавить FK где нужно** — project_id, location_id, status_id
3. **Убрать дубли** — stand текст → только stand_id
4. **Enum для status** — в Drizzle и TypeScript
