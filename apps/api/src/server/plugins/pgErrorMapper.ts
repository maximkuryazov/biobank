import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";
import { fieldLabel } from "../../shared/schemas/validationError.js";

type ConstraintMapping = {
  field: string;
  message: string;
  statusCode: number;
};

const CONSTRAINT_DICTIONARY: Record<string, ConstraintMapping> = {
  biomaterial_types_name_active_uniq: {
    field: "name",
    message: "Тип образца с таким названием уже существует",
    statusCode: 409,
  },
  locations_name_active_uniq: {
    field: "name",
    message: "Локация с таким названием уже существует",
    statusCode: 409,
  },
  statuses_name_active_uniq: {
    field: "name",
    message: "Статус с таким названием уже существует",
    statusCode: 409,
  },
  stands_barcode_active_uniq: {
    field: "barcode",
    message: "Штатив с таким штрих-кодом уже существует",
    statusCode: 409,
  },
  biobank_storages_name_active_uniq: {
    field: "name",
    message: "Хранилище с таким названием уже существует",
    statusCode: 409,
  },
  projects_campaign_active_uniq: {
    field: "campaign",
    message: "Проект с такой кампанией уже существует",
    statusCode: 409,
  },
  samples_lvl_active_uniq: {
    field: "lvl",
    message: "Аликвота с таким lv-кодом уже существует",
    statusCode: 409,
  },
  samples_project_csp_active_uniq: {
    field: "aliquot_number",
    message: "Аликвота с таким ЦСП-кодом уже есть в этом проекте",
    statusCode: 409,
  },
  samples_stand_coord_reserved_uniq: {
    field: "rack_position",
    message: "Ячейка в этом штативе уже зарезервирована",
    statusCode: 409,
  },
  samples_stand_position_active_uniq: {
    field: "rack_position",
    message: "Ячейка в этом штативе уже занята",
    statusCode: 409,
  },

  samples_project_id_projects_id_fk: {
    field: "project_id",
    message: "Проект: запись не найдена",
    statusCode: 422,
  },
  samples_biomaterial_type_id_biomaterial_types_id_fk: {
    field: "biomaterial_type_id",
    message: "Тип образца: запись не найдена",
    statusCode: 422,
  },
  samples_status_id_statuses_id_fk: {
    field: "status_id",
    message: "Статус: запись не найдена",
    statusCode: 422,
  },
  samples_location_id_locations_id_fk: {
    field: "location_id",
    message: "Локация: запись не найдена",
    statusCode: 422,
  },
  samples_stand_id_stands_id_fk: {
    field: "stand_id",
    message: "Штатив: запись не найдена",
    statusCode: 422,
  },
  samples_biobank_storage_id_biobank_storages_id_fk: {
    field: "biobank_storage_id",
    message: "Хранилище: запись не найдена",
    statusCode: 422,
  },
  stands_location_id_locations_id_fk: {
    field: "location_id",
    message: "Локация: запись не найдена",
    statusCode: 422,
  },
  stands_biobank_storage_id_biobank_storages_id_fk: {
    field: "biobank_storage_id",
    message: "Хранилище: запись не найдена",
    statusCode: 422,
  },
  biobank_storages_location_id_locations_id_fk: {
    field: "location_id",
    message: "Локация: запись не найдена",
    statusCode: 422,
  },
  transfers_sample_id_samples_id_fk: {
    field: "sample_id",
    message: "Образец: запись не найдена",
    statusCode: 422,
  },
  transfers_from_location_id_locations_id_fk: {
    field: "from_location_id",
    message: "Локация отправления: запись не найдена",
    statusCode: 422,
  },
  transfers_to_location_id_locations_id_fk: {
    field: "to_location_id",
    message: "Локация назначения: запись не найдена",
    statusCode: 422,
  },

  transfers_different_locations: {
    field: "to_location_id",
    message: "Локация отправления и локация назначения должны отличаться",
    statusCode: 422,
  },
  stands_capacity_check: {
    field: "capacity",
    message: "Вместимость штатива должна быть больше нуля",
    statusCode: 422,
  },
  stands_current_count_check: {
    field: "current_count",
    message: "Заполненность штатива должна быть от нуля до его вместимости",
    statusCode: 422,
  },
  samples_volume_initial_positive: {
    field: "volume_initial",
    message: "Объём (нач.) должен быть больше нуля",
    statusCode: 422,
  },
  samples_volume_remaining_nonneg: {
    field: "volume_remaining",
    message: "Объём (ост.) не может быть отрицательным",
    statusCode: 422,
  },
  samples_volume_remaining_le_initial: {
    field: "volume_remaining",
    message: "Объём (ост.) не может превышать объём (нач.)",
    statusCode: 422,
  },
};

interface PgErrorShape {
  code?: string;
  constraint?: string;
  column?: string;
  table?: string;
  detail?: string;
}

function extractPgError(error: unknown): PgErrorShape | null {
  if (!error || typeof error !== "object") return null;
  const err = error as Record<string, unknown> & { cause?: unknown };
  if (typeof err.code === "string") {
    return err as PgErrorShape;
  }
  if (err.cause) {
    return extractPgError(err.cause);
  }
  return null;
}

export function pgErrorHandler(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  const pgError = extractPgError(error);

  if (pgError?.code && pgError.constraint) {
    const mapping = CONSTRAINT_DICTIONARY[pgError.constraint];
    if (mapping) {
      reply.code(mapping.statusCode).send({
        error: mapping.message,
        message: mapping.message,
        field: mapping.field,
      });
      return;
    }
  }

  if (pgError?.code === "23502" && pgError.column) {
    const text = `${fieldLabel(pgError.column)}: поле обязательно`;
    reply.code(422).send({
      error: text,
      message: text,
      field: pgError.column,
    });
    return;
  }

  if (error.validation) {
    reply.code(400).send({
      error: "ValidationError",
      message: error.message,
      details: error.validation,
    });
    return;
  }

  request.log.error({ err: error, url: request.url }, "Unhandled error");
  reply.code(error.statusCode ?? 500).send({
    error: error.name || "InternalServerError",
    message: error.message || "An unexpected error occurred",
  });
}
