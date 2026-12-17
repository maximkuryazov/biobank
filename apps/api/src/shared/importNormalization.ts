export function normalizeImportReference(value?: string | null): string {
  return value?.trim().toLocaleLowerCase("ru-RU") ?? "";
}
