import { SAMPLE_STATUS_VARIANTS } from "@/constants/sampleStatus";
import type { Sample } from "@/types/sample";

export const getStatusBadgeVariant = (statusName: string) => {
  return SAMPLE_STATUS_VARIANTS[
    statusName as keyof typeof SAMPLE_STATUS_VARIANTS
  ];
};

export const formatSampleLocation = (sample: Sample) => {
  return {
    primary: sample.biomaterial_type_name,
    secondary: `${sample.shelf ?? ""} / ${sample.rack ?? ""}${
      sample.cell ? ` / Ячейка ${sample.cell}` : ""
    }`,
  };
};

export const formatDate = (dateString: string, locale = "ru-RU"): string => {
  return new Date(dateString).toLocaleDateString(locale);
};

export const formatDateTime = (dateString: string, locale = "ru-RU"): string => {
  try {
    return new Date(dateString).toLocaleString(locale, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return dateString;
  }
};
