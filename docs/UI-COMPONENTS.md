# UI Components — Biobank Web

## Стек

- **Chakra UI v3** — базовая библиотека компонентов
- **Tailwind CSS v4** — утилитарные стили
- **Lucide React** — иконки

---

## Компоненты Chakra UI (прямой импорт)

Эти компоненты импортируются напрямую из `@chakra-ui/react`:

| Компонент | Назначение | Использование |
|-----------|------------|---------------|
| `Box` | Базовый контейнер div | Везде — обёртки, отступы, flexbox |
| `VStack` | Вертикальный стек | Формы, списки, вертикальная раскладка |
| `HStack` | Горизонтальный стек | Кнопки в ряд, хедер, элементы в линию |
| `Grid` | CSS Grid | Сетки форм, карточки |
| `GridItem` | Ячейка Grid | Элементы внутри Grid |
| `Text` | Текстовый элемент | Лейблы, описания, параграфы |
| `Heading` | Заголовок | h1-h6, заголовки страниц |
| `Spinner` | Индикатор загрузки | Ожидание данных |
| `Circle` | Круглый элемент | Иконки в круге, аватары |
| `Field` | Обёртка для формы | Лейбл + инпут + ошибка |
| `IconButton` | Кнопка-иконка | Сворачивание меню, действия |
| `NativeSelect` | Нативный select | Выбор проекта, статуса |

---

## Кастомные обёртки (`src/components/ui/`)

Обёртки над Chakra компонентами для единообразного API:

### Badge (`badge.tsx`)
```tsx
import { Badge } from '@/components/ui/badge';

<Badge colorPalette="red">Администратор</Badge>
<Badge colorPalette="blue">Лаборант</Badge>
```
**Props:** все Chakra Badge props + `className`

---

### Button (`button.tsx`)
```tsx
import { Button } from '@/components/ui/button';

<Button variant="solid" size="md">Сохранить</Button>
<Button variant="outline" size="sm">Отмена</Button>
<Button variant="ghost">Иконка</Button>
```
**Variants:** `solid` | `outline` | `ghost` | `link`
**Sizes:** `xs` | `sm` | `md` | `lg`

---

### Card (`card.tsx`)
```tsx
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';

<Card>
  <CardHeader>
    <CardTitle>Заголовок</CardTitle>
  </CardHeader>
  <CardContent>
    Содержимое
  </CardContent>
  <CardFooter>
    <Button>Действие</Button>
  </CardFooter>
</Card>
```
**Экспорты:** `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`

---

### Dialog (`dialog.tsx`)
```tsx
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';

<Dialog>
  <DialogTrigger asChild>
    <Button>Открыть</Button>
  </DialogTrigger>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Заголовок</DialogTitle>
    </DialogHeader>
    {/* контент */}
    <DialogFooter>
      <Button>OK</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

---

### Table (`table.tsx`)
```tsx
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';

<Table>
  <TableHeader>
    <TableRow>
      <TableHead>Колонка 1</TableHead>
      <TableHead>Колонка 2</TableHead>
    </TableRow>
  </TableHeader>
  <TableBody>
    <TableRow>
      <TableCell>Значение 1</TableCell>
      <TableCell>Значение 2</TableCell>
    </TableRow>
  </TableBody>
</Table>
```

---

### Input (`input.tsx`)
```tsx
import { Input } from '@/components/ui/input';

<Input placeholder="Введите текст" />
<Input type="password" />
```

---

### Textarea (`textarea.tsx`)
```tsx
import { Textarea } from '@/components/ui/textarea';

<Textarea placeholder="Комментарий" rows={4} />
```

---

### Select (`select.tsx`)
```tsx
import { Select, SelectTrigger, SelectContent, SelectItem } from '@/components/ui/select';

<Select value={value} onValueChange={setValue}>
  <SelectTrigger>
    <SelectValue placeholder="Выберите" />
  </SelectTrigger>
  <SelectContent>
    <SelectItem value="1">Вариант 1</SelectItem>
    <SelectItem value="2">Вариант 2</SelectItem>
  </SelectContent>
</Select>
```

---

### Tabs (`tabs.tsx`)
```tsx
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

<Tabs value={tab} onValueChange={setTab}>
  <TabsList>
    <TabsTrigger value="tab1">Вкладка 1</TabsTrigger>
    <TabsTrigger value="tab2">Вкладка 2</TabsTrigger>
  </TabsList>
  <TabsContent value="tab1">Содержимое 1</TabsContent>
  <TabsContent value="tab2">Содержимое 2</TabsContent>
</Tabs>
```

---

### Tooltip (`tooltip.tsx`)
```tsx
import { Tooltip } from '@/components/ui/tooltip';

<Tooltip content="Подсказка">
  <Button>Hover me</Button>
</Tooltip>
```

---

### Toaster (`toaster.tsx`)
```tsx
import { toaster } from '@/components/ui/toaster';

toaster.success({ title: 'Успешно!' });
toaster.error({ title: 'Ошибка', description: 'Что-то пошло не так' });
```

---

### ColorMode (`color-mode.tsx`)
```tsx
import { useColorMode, ColorModeButton } from '@/components/ui/color-mode';

const { colorMode, toggleColorMode } = useColorMode();
<ColorModeButton />
```

---

## Иконки (Lucide)

```tsx
import { BeakerIcon, PlusCircle, ArrowRightLeft, FolderOpen, UserCircle, 
         ChevronLeft, ChevronRight, LogOut, User, Shield, Trash2, Edit } from 'lucide-react';

<BeakerIcon size={20} />
<PlusCircle size={16} color="blue" />
```

**Часто используемые:**
- `BeakerIcon` — лаборатория
- `FolderOpen` — проекты
- `PlusCircle` — добавить
- `ArrowRightLeft` — передача
- `UserCircle` — профиль
- `LogOut` — выход
- `ChevronLeft/Right` — навигация
- `Trash2` — удалить
- `Edit` — редактировать

---

## Паттерны использования

### Форма с Field
```tsx
<VStack gap="4">
  <Field.Root>
    <Field.Label>Название</Field.Label>
    <Input value={name} onChange={(e) => setName(e.target.value)} />
    <Field.ErrorText>Обязательное поле</Field.ErrorText>
  </Field.Root>
</VStack>
```

### Карточка с таблицей
```tsx
<Card>
  <CardHeader>
    <HStack justify="space-between">
      <CardTitle>Образцы</CardTitle>
      <Button size="sm">Добавить</Button>
    </HStack>
  </CardHeader>
  <CardContent>
    <Table>
      {/* ... */}
    </Table>
  </CardContent>
</Card>
```

### Модальное окно подтверждения
```tsx
<Dialog open={isOpen} onOpenChange={setIsOpen}>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Удалить?</DialogTitle>
    </DialogHeader>
    <Text>Это действие нельзя отменить</Text>
    <DialogFooter>
      <Button variant="outline" onClick={() => setIsOpen(false)}>Отмена</Button>
      <Button colorPalette="red" onClick={handleDelete}>Удалить</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

---

## Цветовые палитры (Chakra)

- `blue` — основной акцент
- `red` — ошибки, удаление, админ
- `green` — успех
- `gray` — нейтральный, отключённый
- `orange` — предупреждения

```tsx
<Badge colorPalette="blue">Активный</Badge>
<Button colorPalette="red">Удалить</Button>
```
