export function previewPatientNumber(rawCsp: string | null | undefined): string | null {
  if (!rawCsp) return null;
  if (rawCsp.length <= 4) return null;
  const patient = rawCsp.slice(0, -4).trim();
  return patient.length > 0 ? patient : null;
}
