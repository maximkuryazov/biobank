# Biobank API

REST API для управления биологическими образцами на базе PostgreSQL, Fastify и Drizzle ORM.

## Структура базы данных

API хранит образцы со следующими полями:
- **project** - название проекта
- **biomaterial_type** - тип биоматериала (например, "Цельная кровь")
- **aliquot_number** - уникальный номер аликвоты
- **rack_position** - позиция в штативе (например, "A1", "B2")
- **rack_number** - номер штатива
- **cell** - номер ячейки
- **shelf** - номер полки
- **rack** - номер рэка
- **biobank_storage** - биобанк хранилище
- **temperature** - температурный режим хранения

## Быстрый старт

### 1. Установка зависимостей

```bash
pnpm install
```

### 2. Запуск PostgreSQL

```bash
# Из корня монорепы
podman-compose up -d db
```

### 3. Настройка окружения

Создайте файл `.env` на основе `.env.example`:

```bash
cp .env.example .env
```

Отредактируйте `.env`:
```env
NODE_ENV=development
HOST=0.0.0.0
PORT=3000

DATABASE_URL=postgresql://biobank:biobank123@localhost:5432/biobank
```

### 4. Генерация и применение миграций

```bash
pnpm db:generate
pnpm db:migrate
```

### 5. Запуск сервера

Для разработки (с автоперезагрузкой):
```bash
pnpm dev
```

Для production:
```bash
pnpm build
pnpm start
```

## API Endpoints

API документация доступна по адресу: `http://localhost:3000/docs`

### Аутентификация

Все endpoints (кроме `/health`) требуют Bearer Token аутентификации:

```bash
Authorization: Bearer your-secret-token-here
```

### Основные endpoints

#### Health Check
```
GET /health
```

#### Получить все образцы
```
GET /samples?project=CLN002&limit=100&offset=0
```

Query параметры:
- `project` - фильтр по проекту
- `biomaterial_type` - фильтр по типу биоматериала
- `biobank_storage` - фильтр по хранилищу
- `aliquot_number` - поиск по номеру аликвоты (частичное совпадение)
- `limit` - количество записей (по умолчанию 100, максимум 1000)
- `offset` - смещение для пагинации

#### Получить образец по ID
```
GET /samples/:id
```

#### Создать новый образец
```
POST /samples
Content-Type: application/json

{
  "project": "CLN002",
  "biomaterial_type": "Цельная кровь",
  "aliquot_number": "277094272111",
  "rack_position": "A1",
  "rack_number": "1010020001",
  "cell": "1",
  "shelf": "1020060014",
  "rack": "3",
  "biobank_storage": "410124000062",
  "temperature": -80
}
```

#### Обновить образец
```
PATCH /samples/:id
Content-Type: application/json

{
  "rack_position": "B5",
  "temperature": -20
}
```

#### Удалить образец
```
DELETE /samples/:id
```

## Скрипты

- `pnpm dev` - запуск в режиме разработки с hot reload
- `pnpm build` - сборка проекта
- `pnpm start` - запуск production версии
- `pnpm db:generate` - генерация миграций из схемы
- `pnpm db:migrate` - применение миграций к БД
- `pnpm db:studio` - запуск Drizzle Studio для просмотра БД

## Примеры использования

### Создание образца
```bash
curl -X POST http://localhost:3000/samples \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer your-secret-token-here" \
  -d '{
    "project": "CLN002",
    "biomaterial_type": "Цельная кровь",
    "aliquot_number": "277094272111",
    "rack_position": "A1",
    "rack_number": "1010020001",
    "cell": "1",
    "shelf": "1020060014",
    "rack": "3",
    "biobank_storage": "410124000062",
    "temperature": -80
  }'
```

### Получение всех образцов проекта
```bash
curl http://localhost:3000/samples?project=CLN002 \
  -H "Authorization: Bearer your-secret-token-here"
```

### Поиск по номеру аликвоты
```bash
curl "http://localhost:3000/samples?aliquot_number=277094" \
  -H "Authorization: Bearer your-secret-token-here"
```

## Технологии

- **Node.js** 20+
- **TypeScript** 5+
- **Fastify** - быстрый веб-фреймворк
- **Drizzle ORM** - TypeScript ORM для PostgreSQL
- **PostgreSQL** 16 - база данных
- **Zod** - валидация схем
- **Swagger/OpenAPI** - документация API

## Структура проекта

```
src/
├── config/          # Конфигурация приложения
├── db/
│   ├── schemas/     # Схемы БД (Drizzle)
│   ├── libs/        # Утилиты для работы с БД
│   ├── Database.ts  # Экспорт всех схем
│   └── createDb.ts  # Создание подключения к БД
├── server/
│   ├── plugins/     # Fastify плагины (авторизация)
│   ├── routes/      # API routes
│   └── server.ts    # Настройка Fastify сервера
├── types/           # TypeScript типы
└── index.ts         # Точка входа
```

## Разработка

### Добавление нового поля в схему

1. Отредактируйте `src/db/schemas/Sample.ts`
2. Сгенерируйте миграцию: `pnpm db:generate`
3. Примените миграцию: `pnpm db:migrate`

### Просмотр данных в БД

```bash
pnpm db:studio
```

Откроется веб-интерфейс Drizzle Studio на `https://local.drizzle.studio`
