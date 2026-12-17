# sampleAdd v2 — техническое задание

Дата: 2026-06-15  
Ветка: CRDEV-69-backup-to-dev → main  
Визуальные артефакты: `docs/sampleadd-v2-mockups.html`, `docs/sampleadd-v2-flow.drawio`

---

## 1. Контекст и цель

Текущий флоу добавления образцов (SampleAddScanner) работает, но имеет структурные проблемы:
- аликвоты идентифицируются только по `aliquot_number` (ШК), который сейчас `NOT NULL UNIQUE (project_id, aliquot_number)` — это блокирует реальный сценарий, когда у пробирки производителя есть собственный штрихкод (ЛВЛ) вместо или вместе с лабораторным;
- нет режима ввода ЛВЛ без ШК;
- матрица штатива отделена от очереди; live-превью пик-за-пиком не реализовано;
- раскладка по матрице — отложенная (через «Подтвердить очередь»), не мгновенная.

Цель: расширить модель идентичности аликвоты (ввести два кода), перестроить UX сканера в режим live-превью, сохранив всю существующую механику черновиков и массового commit'а.

Ссылки на согласованные моки: `docs/sampleadd-v2-mockups.html`.  
Схема состояний: `docs/sampleadd-v2-flow.drawio`.  
Существующая UX-спека состояний S0–S5: `apps/web/src/features/sampleAdd/FLOW.md`.

---

## 2. Модель данных и миграция БД

### 2.1 Текущее состояние `samples` (Sample.ts)

Поля, затронутые изменением:

```
aliquot_number  text().notNull()
lvl             text()                          -- уже nullable, уже есть
```

Текущие индексы/констрейнты, затрагивающие эти поля:

```
uniqueIndex("samples_project_aliquot_unique")
  .on(project_id, aliquot_number)
  .where("is_reserved = false AND deleted_at IS NULL")
```

Записи с `aliquot_number = "000"` (зарезервированные ячейки) покрываются отдельным индексом `samples_stand_coord_reserved_uniq` и флагом `is_reserved = true`.

### 2.2 Целевое состояние

#### Что снять

| Что | Как |
|-----|-----|
| `NOT NULL` с `aliquot_number` | Drizzle: убрать `.notNull()`, тип становится `text()` |
| Уникальный индекс `samples_project_aliquot_unique` | Удалить полностью |

#### Что добавить

| Что | Описание |
|-----|-----|
| `CHECK (aliquot_number IS NOT NULL OR lvl IS NOT NULL)` | Инвариант: хотя бы один код присутствует. Имя констрейнта: `samples_at_least_one_code` |
| `UNIQUE INDEX samples_lvl_active_uniq` на `(lvl) WHERE lvl IS NOT NULL AND deleted_at IS NULL` | Глобально (без `project_id`). ЛВЛ — код производителя, уникален во вселенной, поэтому без фильтрации по проекту |

#### Итоговая дельта к Sample.ts

```
// БЫЛО:
aliquot_number: text().notNull()

// СТАЛО:
aliquot_number: text()

// ДОБАВИТЬ в секцию constraints:
check("samples_at_least_one_code",
  sql`${table.aliquot_number} IS NOT NULL OR ${table.lvl} IS NOT NULL`)

// ДОБАВИТЬ в секцию индексов:
uniqueIndex("samples_lvl_active_uniq")
  .on(table.lvl)
  .where(sql`lvl IS NOT NULL AND deleted_at IS NULL`)

// УДАЛИТЬ:
uniqueIndex("samples_project_aliquot_unique")
  .on(table.project_id, table.aliquot_number)
  .where(sql`is_reserved = false AND deleted_at IS NULL`)
```

### 2.3 Миграция Drizzle

Текущая история миграций: один baseline `0000_deep_karen_page`. Новая миграция добавляется в конец истории как `0001_*`.

Шаги миграции в одном SQL-файле, в одной транзакции:

1. `ALTER TABLE samples ALTER COLUMN aliquot_number DROP NOT NULL;`
2. `DROP INDEX samples_project_aliquot_unique;`
3. `ALTER TABLE samples ADD CONSTRAINT samples_at_least_one_code CHECK (aliquot_number IS NOT NULL OR lvl IS NOT NULL);`
4. `CREATE UNIQUE INDEX samples_lvl_active_uniq ON samples (lvl) WHERE lvl IS NOT NULL AND deleted_at IS NULL;`

### 2.4 Аудит данных перед миграцией (обязательно)

Новый уникальный индекс `samples_lvl_active_uniq` сломается при создании, если в базе уже есть строки с дублирующимися `lvl`. Перед запуском миграции необходимо выполнить проверку:

```sql
SELECT lvl, COUNT(*) AS cnt
FROM samples
WHERE lvl IS NOT NULL AND deleted_at IS NULL
GROUP BY lvl
HAVING COUNT(*) > 1;
```

Если есть дубли — они должны быть разрешены вручную (удаление, soft-delete или обнуление `lvl`) до применения миграции. Миграцию на прод (`rabota`) без этой проверки не запускать.

Дополнительно: шаг 3 (CHECK `at_least_one_code`) сработает для новых вставок. Существующие строки с `aliquot_number = NULL` в базе отсутствуют (поле сейчас `NOT NULL`), поэтому проверка существующих данных по этому констрейнту не нужна.

---

## 3. Изменения бэкенда

### 3.1 `insertSamplesBulk` (apps/api/src/db/actions/insertSamplesBulk.ts)

**Текущее поведение**: дубли ШК в рамках проекта (`(project_id, aliquot_number)`) отфильтровываются в `dbSkipped` и молча пропускаются (`reason: "already_exists_in_db"`). `onConflictDoNothing()` страхует от гонки.

**Что меняется**:

1. Поле `aliquot_number` в типе `BulkSampleInput` становится `aliquot_number?: string` (nullable). Оба поля опциональны в типе, инвариант «хотя бы одно» проверяется на уровне БД (CHECK).

2. Логика дедупликации по ШК сохраняется как есть — только теперь она срабатывает только если `aliquot_number != null`. Если `aliquot_number == null`, запись пропускается в блоке `nonReserved`-дедупликации; дубль ЛВЛ поймает уникальный индекс и всплывёт через `pgErrorMapper`.

3. В блок логирования (`logAction`) передавать `{ aliquot_number: row.aliquot_number ?? null, lvl: row.lvl ?? null }` — чтобы аудит-лог работал для обоих режимов.

**Что НЕ меняется**: `onConflictDoNothing()`, `findCellConflicts`, `mapVolumeFields`, транзакционная логика.

### 3.2 `commitDraft` (apps/api/src/db/actions/commitDraft.ts)

**Что меняется**:

1. Тип `CommitSampleInput` наследует изменения `BulkSampleInput` — `aliquot_number` становится `aliquot_number?: string`.

2. В блоке определения `toInsert` проверить: если в `samples` приходит запись с `aliquot_number == null` и `lvl == null` — выбросить ошибку до вставки. Это защита в дополнение к DB-CHECK.

**Что НЕ меняется**: логика версионирования черновика, работа со `stands`, `findOrCreateEmptyBiomaterialTypeId`, весь FK-валидационный путь (`validateSampleFKsBulk`).

### 3.3 `draftsRoute` (apps/api/src/server/routes/draftsRoute.ts)

Схема `commitSampleSchema`:

```
// БЫЛО:
aliquot_number: z.string().min(1)

// СТАЛО:
aliquot_number: z.string().min(1).optional()
```

Добавить рефайн: `.refine(data => data.aliquot_number || data.lvl, { message: "aliquot_number or lvl required" })`.

Поле `lvl` уже присутствует в схеме как `z.string().optional()` — не трогать.

**Черновик (PUT /drafts/me)**: схема `draftAliquotSchema` хранит `manufacturer_code` (это `aliquot_number`) и `lvl`. Добавить `lvl` как явное поле если его нет; `manufacturer_code` сделать опциональным строго в соответствии с новым инвариантом.

Текущий `draftAliquotSchema.manufacturer_code: z.string()` — сделать `z.string().optional()`.

### 3.4 `pgErrorMapper` (apps/api/src/server/plugins/pgErrorMapper.ts)

Добавить новую запись в `CONSTRAINT_DICTIONARY`:

```ts
samples_lvl_active_uniq: {
  field: "lvl",
  message: "Aliquot with this LVL code already exists",
  statusCode: 409,
},
```

Удалить (или оставить как неактивную) запись `samples_project_aliquot_unique` — индекс будет удалён миграцией, констрейнт из словаря больше не нужен. Безопаснее оставить на первое время: если индекс по каким-то причинам не удалён — маппер отработает правильно. Удалить в следующей очистке.

### 3.5 `validateSampleFKs` и `validateSampleFKsBulk`

Изменений не требуется. Валидация FK не затрагивает `aliquot_number` или `lvl`.

### 3.6 Обработка ошибок на фронте (`parseCommitError` / `handleSave`)

В `SampleAddScanner.tsx` в `handleSave` добавить ветку для `lvl_duplicate`:

```
} else if (kind === "lvl_duplicate") {
  toaster.create({
    title: "Дубль ЛВЛ-кода",
    description: "Пробирка с таким кодом производителя уже зарегистрирована",
    type: "error",
  });
}
```

Добавить `"lvl_duplicate"` в `parseCommitError` — распознаётся по тексту ответа `"Aliquot with this LVL code already exists"` или полю `field === "lvl"`.

---

## 4. Изменения фронта

Общий принцип: существующая архитектура (DraftProvider → useAliquotForm → SampleAddScanner → компоненты) сохраняется. Изменения точечные — новый переключатель режима, модификация очереди, live-размещение.

### 4.1 Тип `AliquotEntry` (DraftProvider)

Добавить поле `lvl: string` (уже есть — в `mapSampleToAliquot` оно читается). Убедиться, что `manufacturer_code` (алиас `aliquot_number`) допускает пустую строку в клиентском состоянии.

Константа `INITIAL_ALIQUOT` должна включать `lvl: ""`.

### 4.2 Переключатель режима ввода (`InputModeToggle`)

Новый компонент. Три значения:

| Значение | Поведение |
|----------|-----------|
| `barcode_only` | Одно поле ввода. Значение → `aliquot_number`. `lvl = null`. |
| `lvl_only` | Одно поле ввода (моноширинный шрифт). Значение → `lvl`. `aliquot_number = null`. |
| `both` | Два поля попарно: сначала ШК → фокус переходит на ЛВЛ → Enter создаёт одну аликвоту с обоими полями. |

Режим хранится в `localStorage` с ключом `sampleAdd.inputMode`. При старте сессии берётся из `localStorage`, дефолт — `barcode_only`.

Смена режима при непустой очереди: показать inline-предупреждение «Очередь будет сброшена при смене режима» + кнопка подтверждения. Очередь не сбрасывается молча.

Место в layout: над полем ввода в `BarcodeScannerSection`, три кнопки-таба (radio-group визуально).

### 4.3 Изменения `BarcodeScannerSection`

**Что меняется**:
- Принимает новый проп `inputMode: "barcode_only" | "lvl_only" | "both"`.
- В режиме `both` рендерит два `<Input>` — `barcodeInput` и `lvlInput`; фокус автоматически переходит с первого на второй после заполнения (по Enter или blur+not-empty). Второй `<Input>` имеет `fontFamily={LINEAR.mono}`.
- В режиме `lvl_only` — один `<Input>` с `fontFamily={LINEAR.mono}`.
- В режиме `barcode_only` — без изменений (текущий `<Input>`).
- Проп `onAddBarcodeToList` переименовывается в `onAddToQueue` и принимает `{ aliquotNumber?: string; lvl?: string }`.

**Live-превью пик-за-пиком**: вместо накопления очереди и отложенного «Подтвердить» — каждый завершённый пик (Enter / авто-переход) немедленно вызывает `addSingleAliquotToActive`. Аликвота ставится в матрицу активного штатива со статусом `queued` (светло-зелёный). Явная «очередь»-список убирается из левой колонки (или сохраняется как collapsible-список queued-ячеек для проверки — решение на реализации, принципиально не влияет).

Кнопка «Подтвердить очередь» переименовывается в «Зафиксировать расположение» и переводит `queued → confirmed` для всех ячеек активного штатива без перераскладки. Кнопка активна только если есть queued-ячейки.

### 4.4 Live-раскладка: новая функция `addSingleAliquotToActive`

Добавить в `useAliquotForm` (или в `DraftProvider` как action):

- Создаёт одну `AliquotEntry` с `placed: true`, `queued: true`, автоматически присваивает следующую свободную координату в активном штативе (та же логика что в `placeUnplacedInActiveStand` — A1→A2→…).
- Если активный штатив заполнен — автоматически создаёт новый штатив (тост «Создан STAND-XXX»). Логика аналогична текущему fallback-баннеру `S4_Unplaced`.
- Добавляет запись в `stand.aliquots` активного штатива.

Тип `AliquotEntry` расширяется полем `queued: boolean` (дефолт `false`). Существующие `placed: true` без `queued` считаются `confirmed`.

### 4.5 Drag-and-drop `queued`-ячеек в матрице

Компонент `StandCard` (через `AliquotMatrixVisualization`) должен поддерживать drag-and-drop для ячеек в состоянии `queued`:
- Перетаскивание с ячейки A → на пустую ячейку B: меняет `coordinate` аликвоты.
- Перетаскивание на занятую ячейку (filled/confirmed/reserved): запрещено — ячейка не принимает drop (визуальный курсор `not-allowed`).
- Перетаскивание `confirmed` или `filled` ячейки — запрещено (только queued).

Реализация: нативный HTML5 drag-and-drop (`draggable`, `onDragStart`, `onDragOver`, `onDrop`) без внешних библиотек.

### 4.6 Кнопка «Зафиксировать расположение»

Место: в левой колонке под BarcodeScannerSection (или inline в заголовке матрицы активного штатива — на усмотрение реализации).

Действие: `dispatch({ type: "CONFIRM_QUEUED", standId: activeStandId })` — ставит `queued: false` всем аликвотам активного штатива.

После фиксации кнопка скрывается/становится disabled. Кнопка «Сохранить» доступна и без фиксации — queued-аликвоты включаются в commit (фиксация не обязательна перед сохранением, это только визуальное подтверждение).

### 4.7 Состояния ячейки матрицы

Расширение (было 3, стало 4):

| Состояние | `placed` | `queued` | `reserved` | Цвет |
|-----------|----------|----------|------------|------|
| `empty` | false | — | — | `--cell-empty` (#F8FAFC) |
| `queued` | true | true | false | `--cell-queued` (#E0F2FE), бордер `--cell-queued-border` |
| `confirmed` (было `filled`) | true | false | false | `--cell-filled` (#0F766E) |
| `reserved` | true | — | true | `--cell-reserved` (#E2E8F0) |

Токены уже определены в `docs/sampleadd-v2-mockups.html` — использовать как есть.

### 4.8 `ScannerCanvas` — объединённый контейнер «Партия»

По согласованному требованию: реквизиты партии (`BatchRequisitesSection`) визуально объединены с матрицей активного штатива под заголовком «Партия → активный штатив STAND-NNN».

Реализация: `BatchRequisitesSection` переносится в правую колонку (`ScannerCanvas`), располагается над таблицей аликвот, ниже карточек штативов. В левой колонке блок «Реквизиты» убирается.

Семантика не меняется: реквизиты применяются к аликвотам активного штатива через `SET_STAND_BATCH_FIELD` (текущий механизм).

### 4.9 Порядок блоков в левой колонке

```
Проект (ProjectSelect)
Штатив (StandPickerSection)      ← уже поднят выше Сканера (ветка sampleadd-stand-above-scanner)
Режим ввода (InputModeToggle)    ← новый
Сканер (BarcodeScannerSection)
```

`BatchRequisitesSection` переезжает в правую колонку (п. 4.8).

### 4.10 Матрица — динамический размер

Матрица уже принимает `rows`/`columns` из `Stand` (реализовано в `useAliquotForm.addStand` через `inferStandSize` и `standFromRegistry`). Компонент `AliquotMatrixVisualization` должен принимать `rows`/`columns` пропсом и не хардкодить значений. Дефолт при отсутствии данных из реестра — 9×9.

Это уже частично реализовано в текущем коде (`stand.rows`, `stand.columns` в `Stand`-типе). Задача: убедиться, что компонент визуализации использует эти значения, а не хардкод.

### 4.11 Предупреждение о дубле ШК

Дубли ШК (когда `aliquot_number` присутствует и повторяется в рамках проекта) — НЕ ошибка вставки (уникальный индекс снят). Это предупреждение в UI:
- При добавлении пика в матрицу: если `aliquot_number` уже встречается среди аликвот активного черновика — показать inline-предупреждение рядом с ячейкой (оранжевый бордер + иконка).
- `useExistingAliquots` → `duplicateCodes` — логика сохраняется, только теперь сравнение идёт по `aliquot_number` когда он есть, или по `lvl` когда только `lvl`.
- Предупреждение не блокирует сохранение.

---

## 5. Edge cases

| Ситуация | Поведение |
|----------|-----------|
| `aliquot_number = null` и `lvl = null` | Запрещено на трёх уровнях: валидация Zod в `commitSampleSchema` (`refine`), guard в `commitDraft` до INSERT, DB CHECK `samples_at_least_one_code`. Ответ API: 400, `aliquot_number or lvl required`. |
| Дубль `lvl` при вставке | Уникальный индекс `samples_lvl_active_uniq` выбрасывает PG-ошибку 23505. `pgErrorMapper` отдаёт 409 `{ field: "lvl", message: "Aliquot with this LVL code already exists" }`. Фронт показывает тост «Дубль ЛВЛ-кода» и не сбрасывает черновик. |
| Дубль `aliquot_number` в рамках проекта | Не ошибка БД. `insertSamplesBulk` возвращает в `skipped` с `reason: "already_exists_in_db"`. Фронт показывает предупреждение в UI (оранжевый цвет ячейки/строки). Чекаутится сколько вставилось, сколько пропущено. |
| Переполнение штатива при live-раскладке | При `addSingleAliquotToActive`: если свободных ячеек нет — создаётся новый штатив автоматически (тост «Создан STAND-NNN»), аликвота помещается туда. |
| Drag-and-drop на занятую ячейку | `onDragOver` возвращает без `preventDefault()`, drop не принимается. Курсор `not-allowed`. |
| Смена режима ввода с непустой очередью | Показать inline-предупреждение. Смена происходит только по явному подтверждению пользователя. Очередь сбрасывается. |
| Сохранение без «Зафиксировать расположение» | Разрешено. `queued`-аликвоты включаются в commit с текущими координатами. |
| Перетаскивание `confirmed`/`filled` ячейки | `draggable={false}` для ячеек с `queued === false`. |
| Штатив не найден в реестре | Поведение не меняется: диалог `StandTypeDialog` запрашивает тип, создаётся через `standsApi.create`. |
| Нет интернета при сохранении | Без изменений: тост «Не удалось сохранить», данные черновика не теряются. |

---

## 6. Scope / вне scope

### В scope текущего этапа

- Миграция БД: снять `NOT NULL` с `aliquot_number`, удалить `samples_project_aliquot_unique`, добавить `samples_at_least_one_code` CHECK и `samples_lvl_active_uniq` уникальный индекс.
- Бэкенд: `BulkSampleInput.aliquot_number` — nullable, `commitSampleSchema` — рефайн инварианта, `pgErrorMapper` — новый маппинг `samples_lvl_active_uniq`.
- Фронт: переключатель режима ввода, live-раскладка пик-за-пиком, `queued`-состояние ячейки, drag-and-drop queued-ячеек, кнопка «Зафиксировать расположение», перенос `BatchRequisitesSection` в правую колонку, динамический размер матрицы (убрать хардкод).

### Вне scope (перспектива — следующие этапы)

- UI-действие «Зарезервировать ячейку» (сейчас хак через `aliquot_number = "000"` — описан в FLOW.md 9.1). Текущая реализация `sealActiveStandWithReserved` остаётся без изменений.
- Hover по ячейке → всплывающая инфо (биоматериал + номера аликвоты).
- Интеграция штрих-кодировщика (печать этикеток).
- Выделенный справочник штативов на фронте (`stands.ts` API + селект вместо ручного ввода ШК) — FLOW.md 10, помечен TODO.
- Поле `cell` в аликвоте (субпозиция внутри ячейки) — не трогается.

---

## 7. Открытые вопросы

**В7.1. Поведение `insertSamplesBulk.onConflictDoNothing()` при `aliquot_number = null`**

После удаления `samples_project_aliquot_unique` условие `onConflictDoNothing()` будет срабатывать только на `samples_stand_position_active_uniq` и `samples_lvl_active_uniq`. Для записей с `aliquot_number = null` логика `dbSkipped` (проверка по `(project_id, aliquot_number)`) не применяется. Запись вставится даже если аликвота с `lvl = X` уже есть — и именно индекс `samples_lvl_active_uniq` это поймает через 23505. Порядок: `findCellConflicts` → DB INSERT → PG error → pgErrorMapper. Это поведение приемлемо. Подтвердить с командой.

**В7.2. Черновик и `manufacturer_code` = null в localStorage**

Текущий `draftAliquotSchema.manufacturer_code` в `draftsRoute.ts` — `z.string()`. После изменения на `z.string().optional()` старые черновики с `manufacturer_code: ""` (пустая строка) продолжат проходить валидацию. Черновики с полностью отсутствующим ключом — тоже (`.optional()` допускает `undefined`). Проблем нет, но стоит убедиться, что `DraftProvider` при гидрации из черновика не подставляет `undefined` туда, где ожидается строка.

---

## Самопроверка

Проверено: нет placeholder/TODO в теле документа. Требования раздела A, B, C транслированы без противоречий. Трактовка «кнопка Зафиксировать не обязательна для сохранения» зафиксирована явно (п. 4.6 + edge case). Смена режима с непустой очередью — поведение описано однозначно (предупреждение + явное подтверждение). Поле `lvl` в схеме `draftsRoute.draftAliquotSchema` уже существует (в коде строка `lvl: z.string().optional()` в `draftAliquotSchema` не видна явно — нужно проверить при реализации и добавить если отсутствует).
