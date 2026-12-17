import { desc, eq, getTableColumns, sql, type SQL } from "drizzle-orm";
import type { DbActionDeps } from "../../types/DbActionDeps.js";
import { withLoggerAction } from "../libs/withLoggerAction.js";
import { BiobankStorage } from "../schemas/BiobankStorage.js";
import { Location } from "../schemas/Location.js";
import { Sample } from "../schemas/Sample.js";
import { Stand } from "../schemas/Stand.js";
import { StandType } from "../schemas/StandType.js";
import { computeOccupancyPct } from "./standOccupancy.js";

export type StandWithOccupancy = typeof Stand.$inferSelect & {
  location_name: string | null;
  biobank_storage_name: string | null;
  stand_type_name: string | null;
  purpose: string | null;
  occupied: number;
  reserved_count: number;
  occupancy_pct: number;
};

type StandWithOccupancyRow = typeof Stand.$inferSelect & {
  location_name: string | null;
  biobank_storage_name: string | null;
  stand_type_name: string | null;
  purpose: string | null;
  occupied: number;
  reserved_count: number;
};

const occupiedExpr = sql<number>`(
  SELECT COUNT(*)::int FROM ${Sample}
  WHERE ${Sample.stand_id} = ${Stand.id} AND ${Sample.deleted_at} IS NULL
)`;

const reservedExpr = sql<number>`(
  SELECT COUNT(*)::int FROM ${Sample}
  WHERE ${Sample.stand_id} = ${Stand.id} AND ${Sample.deleted_at} IS NULL AND ${Sample.is_reserved} = true
)`;

const purposeExpr = sql<string | null>`(
  SELECT STRING_AGG(DISTINCT ${Sample.purpose}, ', ') FROM ${Sample}
  WHERE ${Sample.stand_id} = ${Stand.id} AND ${Sample.deleted_at} IS NULL AND ${Sample.purpose} IS NOT NULL
)`;

export const getStandsWithOccupancy = withLoggerAction(
  "getStandsWithOccupancy",
  async function getStandsWithOccupancy(
    { db }: DbActionDeps,
    where: SQL | undefined,
  ): Promise<StandWithOccupancy[]> {
    const rows = await db
      .select({
        ...getTableColumns(Stand),
        location_name: Location.name,
        biobank_storage_name: BiobankStorage.name,
        stand_type_name: StandType.name,
        purpose: purposeExpr.as("purpose"),
        occupied: occupiedExpr.as("occupied"),
        reserved_count: reservedExpr.as("reserved_count"),
      })
      .from(Stand)
      .leftJoin(Location, eq(Stand.location_id, Location.id))
      .leftJoin(BiobankStorage, eq(Stand.biobank_storage_id, BiobankStorage.id))
      .leftJoin(StandType, eq(Stand.stand_type_id, StandType.id))
      .where(where)
      .orderBy(desc(Stand.created_at));

    return (rows as StandWithOccupancyRow[]).map((row) => {
      const occupied = Number(row.occupied);
      return {
        ...row,
        occupied,
        reserved_count: Number(row.reserved_count),
        occupancy_pct: computeOccupancyPct(occupied, row.capacity),
      };
    });
  },
);
