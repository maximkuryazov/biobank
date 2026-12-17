import { z } from "zod";

export const FIELD_LABELS: Record<string, string> = {
  project_id: "Проект",
  biomaterial_type_id: "Тип образца",
  status_id: "Статус",
  location_id: "Локация",
  stand_id: "Штатив",
  biobank_storage_id: "Хранилище",
  sample_id: "Образец",
  from_location_id: "Локация отправления",
  to_location_id: "Локация назначения",
  volume_initial: "Объём (нач.)",
  volume_remaining: "Объём (ост.)",
  capacity: "Вместимость",
  current_count: "Заполненность",
  rack_position: "Позиция",
  aliquot_number: "№ аликвоты",
  lvl: "lv-код",
  barcode: "Штрих-код",
  name: "Название",
  campaign: "Кампания",
};

export function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

const REASON_LABELS: Record<string, string> = {
  not_found: "запись не найдена",
  deleted: "запись удалена",
  stand_not_accepting: "штатив закрыт для добавления образцов",
  already_exists_in_db: "уже есть в этом проекте",
  lvl_already_exists: "уже занят другой аликвотой",
  lvl_duplicate_in_request: "повторяется в этом запросе",
  cell_occupied: "ячейка в штативе уже занята",
  cell_reserved: "ячейка в штативе уже зарезервирована",
  unique_violation: "нарушает уникальность записи",
  race_condition: "не сохранено из-за конкурентного изменения",
};

export function reasonLabel(reason: string): string {
  return REASON_LABELS[reason] ?? reason;
}

export function skipReasonMessage(field: string, reason: string): string {
  return `${fieldLabel(field)}: ${reasonLabel(reason)}`;
}

export const validationErrorDetailSchema = z.object({
  field: z.string(),
  id: z.string().optional(),
  reason: z.string().optional(),
  message: z.string(),
  row_index: z.number().optional(),
});

export const validationErrorResponse = z.object({
  error: z.string(),
  message: z.string(),
  field: z.string().optional(),
  details: z.array(validationErrorDetailSchema).optional(),
});

export type ValidationErrorDetail = z.infer<typeof validationErrorDetailSchema>;
export type ValidationErrorBody = z.infer<typeof validationErrorResponse>;

type FieldError = {
  field: string;
  id: string;
  reason: string;
};

type RowFieldErrors = {
  row_index: number;
  errors: FieldError[];
};

function summarize(details: ValidationErrorDetail[]): string {
  if (details.length === 0) return "Проверьте заполненные данные";
  return details.map((d) => d.message).join("; ");
}

export function fkValidationErrorBody(errors: FieldError[]): ValidationErrorBody {
  const details: ValidationErrorDetail[] = errors.map((e) => ({
    field: e.field,
    id: e.id,
    reason: e.reason,
    message: `${fieldLabel(e.field)}: ${reasonLabel(e.reason)}`,
  }));
  const text = summarize(details);
  return {
    error: text,
    message: text,
    field: details.length === 1 ? details[0].field : undefined,
    details,
  };
}

export function bulkFkValidationErrorBody(
  rows: RowFieldErrors[],
): ValidationErrorBody {
  const details: ValidationErrorDetail[] = [];
  for (const row of rows) {
    for (const e of row.errors) {
      details.push({
        field: e.field,
        id: e.id,
        reason: e.reason,
        row_index: row.row_index,
        message: `Строка ${row.row_index + 1}. ${fieldLabel(e.field)}: ${reasonLabel(e.reason)}`,
      });
    }
  }
  const text = summarize(details);
  return { error: text, message: text, details };
}
