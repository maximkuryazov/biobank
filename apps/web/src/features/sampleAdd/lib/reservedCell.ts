export const RESERVED_ALIQUOT_NUMBER = "000";

export const isReservedAliquot = (code: string | null | undefined): boolean =>
  code === RESERVED_ALIQUOT_NUMBER;
