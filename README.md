# Biobank Monorepo

Монорепозиторий для системы управления биобанком, объединяющий Backend API и Frontend веб-приложение.

## Структура проекта

```
biobank-monorepo/
├── apps/
│   ├── api/                # Backend (Fastify + Drizzle ORM + PostgreSQL)
│   └── web/                # Frontend (Next.js 16 + React 19 + Chakra UI)
├── packages/
│   └── types/              # Общие TypeScript типы
├── pnpm-workspace.yaml     # Конфигурация pnpm workspace
├── package.json            # Root package.json
└── compose.yml             # PostgreSQL + API + Web (профили: dev / prod)
```

## Технологии

### Backend (@biobank/api)
- **Framework:** Fastify 5.2
- **Database:** PostgreSQL 16 + Drizzle ORM
- **Auth:** Bearer Token
- **API Docs:** Swagger/OpenAPI
- **Port:** 3000

### Frontend (@biobank/web)
- **Framework:** Next.js 16
- **UI Library:** Chakra UI 3 + Tailwind CSS 4
- **State:** React 19 Hooks
- **Port:** 3001

### Shared (@biobank/types)
- Общие TypeScript типы для backend и frontend
- Модели: Sample, Project, Stand, Transfer

## Быстрый старт

### Предварительные требования
- Node.js >= 20.0.0
- pnpm >= 9.0.0
- PostgreSQL 16 (через Docker)

### Установка зависимостей

```bash
# Установить все зависимости в монорепе
pnpm install
```

### Запуск стека

```bash
# Только PostgreSQL (для локального pnpm dev)
podman-compose up -d db

# Полный dev-стек (db + api + web с hot-reload)
podman-compose --profile dev up -d
```

### Миграции БД

```bash
# Применить миграции
pnpm db:migrate
```

### Запуск проектов

```bash
# Запустить оба проекта одновременно
pnpm dev

# Или по отдельности:
pnpm api:dev      # Backend на http://localhost:3000
pnpm web:dev      # Frontend на http://localhost:3001
```

## Доступные скрипты

- `pnpm dev` - запустить оба проекта в режиме разработки
- `pnpm build` - собрать оба проекта
- `pnpm api:dev` - запустить только backend
- `pnpm web:dev` - запустить только frontend
- `pnpm db:generate` - сгенерировать миграции Drizzle
- `pnpm db:migrate` - применить миграции
- `pnpm db:studio` - открыть Drizzle Studio

## API Endpoints

### Backend API (http://localhost:3000)

#### Samples
- `GET /samples` - список образцов (с фильтрами и пагинацией)
- `GET /samples/:id` - получить образец по ID
- `POST /samples` - создать образец
- `POST /samples/bulk` - массовое создание образцов
- `PATCH /samples/:id` - обновить образец
- `DELETE /samples/:id` - удалить образец
- `GET /samples/stats` - статистика по образцам

#### Projects
- `GET /projects` - список проектов
- `POST /projects` - создать проект
- `GET /projects/:id/samples` - образцы проекта

#### Stands
- `GET /stands` - список штативов
- `POST /stands` - создать штатив
- `GET /stands/:id/samples` - образцы в штативе

#### Transfers
- `GET /transfers` - список передач
- `POST /transfers` - создать передачу
- `PATCH /transfers/:id` - обновить статус

## Переменные окружения

### Backend (apps/api/.env)
```env
NODE_ENV=development
HOST=0.0.0.0
PORT=3000
DATABASE_URL=postgresql://biobank:biobank123@localhost:5432/biobank
```

### Frontend (apps/web/.env.local)
```env
NEXT_PUBLIC_API_URL=http://localhost:3000
NEXT_PUBLIC_API_TOKEN=biobank-secret-token-2026
```

## Данные

В базе данных уже импортировано **16,727 записей** образцов из CSV файла.

## Swagger документация

После запуска backend API, документация доступна по адресу:
http://localhost:3000/docs

## Лицензия

Proprietary
