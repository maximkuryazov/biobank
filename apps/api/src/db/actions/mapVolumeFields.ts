function normalizeRackPosition(value?: string | null): string | null {
  const normalized = value?.trim().toUpperCase();
  return normalized || null;
}

export function mapVolumeFields<
  T extends { volume_initial?: number; volume_remaining?: number },
>(
  body: T,
): Omit<T, "volume_initial" | "volume_remaining"> & {
  volume_initial?: string;
  volume_remaining?: string;
} {
  const { volume_initial, volume_remaining, ...rest } = body;
  const mapped: Omit<T, "volume_initial" | "volume_remaining"> & {
    volume_initial?: string;
    volume_remaining?: string;
  } = { ...rest };

  if ("rack_position" in mapped && typeof mapped.rack_position === "string") {
    mapped.rack_position = normalizeRackPosition(mapped.rack_position) ?? undefined;
  }
  if (volume_initial !== undefined) mapped.volume_initial = String(volume_initial);
  if (volume_remaining !== undefined)
    mapped.volume_remaining = String(volume_remaining);
  return mapped;
}
