export const CELL_RANGE = {
  MIN: 1,
  MAX: 6,
} as const;

export const INITIAL_ALIQUOT = {
  manufacturer_code: "",
  lvl: "",
  biomaterial_type_id: "",
  location_id: "",
  biobank_storage_id: "",
  temperature: null as number | null,
  shelf: "",
  rack: "",
  cell: "",
  coordinate: "",
};
