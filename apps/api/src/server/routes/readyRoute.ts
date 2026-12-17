import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";

type MigrationStatus = "ok" | "missing" | "hash_mismatch";
type DbStatus = "ok" | "fail";

type ReadyResponse =
  | { status: "ok"; db: "ok"; migrations: "ok" }
  | {
      status: "fail";
      db: DbStatus;
      migrations: MigrationStatus;
      details?: string;
    };

const readyResponseSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ok"),
    db: z.literal("ok"),
    migrations: z.literal("ok"),
  }),
  z.object({
    status: z.literal("fail"),
    db: z.enum(["ok", "fail"]),
    migrations: z.enum(["ok", "missing", "hash_mismatch"]),
    details: z.string().optional(),
  }),
]);

interface JournalEntry {
  tag: string;
  idx: number;
  when: number;
}

interface Journal {
  entries: JournalEntry[];
}

async function buildExpectedHashes(): Promise<Set<string>> {
  const journalPath = join(process.cwd(), "drizzle", "meta", "_journal.json");
  const journalRaw = await readFile(journalPath, "utf-8");
  const journal = JSON.parse(journalRaw) as Journal;

  const hashes = new Set<string>();
  for (const entry of journal.entries) {
    const sqlPath = join(process.cwd(), "drizzle", `${entry.tag}.sql`);
    const content = await readFile(sqlPath, "utf-8");
    const hash = createHash("sha256").update(content).digest("hex");
    hashes.add(hash);
  }
  return hashes;
}

export const readyRoute: FastifyPluginAsync = async (fastify) => {
  const expectedHashes = await buildExpectedHashes();

  fastify.get<{ Reply: ReadyResponse }>(
    "/ready",
    {
      schema: {
        tags: ["health"],
        description: "Readiness probe — checks DB connectivity and migrations",
        response: {
          200: readyResponseSchema,
          503: readyResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      const db = fastify.db;

      const dbCheckPromise: Promise<{ status: DbStatus; details?: string }> =
        (async () => {
          let timerId: ReturnType<typeof setTimeout> | undefined;
          const query = db.execute(sql`SELECT 1`).finally(() => {
            if (timerId !== undefined) clearTimeout(timerId);
          });
          const timeout = new Promise<never>((_, reject) => {
            timerId = setTimeout(
              () => reject(new Error("DB check timed out after 2s")),
              2000,
            );
          });
          await Promise.race([query, timeout]);
          return { status: "ok" as const };
        })().catch((err: unknown) => ({
          status: "fail" as const,
          details: err instanceof Error ? err.message : "DB check failed",
        }));

      const migrationsPromise: Promise<{
        status: MigrationStatus;
        details?: string;
      }> = (async () => {
        const result = await db.execute(
          sql`SELECT hash FROM drizzle.__drizzle_migrations`,
        );
        const actualHashes = new Set<string>(
          result.rows.map((row) => (row as { hash: string }).hash),
        );

        const missing = [...expectedHashes].some((h) => !actualHashes.has(h));
        const extra = [...actualHashes].some((h) => !expectedHashes.has(h));

        if (missing) return { status: "missing" as const };
        if (extra) return { status: "hash_mismatch" as const };
        return { status: "ok" as const };
      })().catch((err: unknown) => ({
        status: "missing" as const,
        details: err instanceof Error ? err.message : String(err),
      }));

      const [dbResult, migResult] = await Promise.all([
        dbCheckPromise,
        migrationsPromise,
      ]);

      if (dbResult.status === "ok" && migResult.status === "ok") {
        return reply
          .code(200)
          .send({ status: "ok", db: "ok", migrations: "ok" });
      }

      const detailsParts = [dbResult.details, migResult.details].filter(
        (d): d is string => d !== undefined,
      );

      return reply.code(503).send({
        status: "fail",
        db: dbResult.status,
        migrations: migResult.status,
        ...(detailsParts.length > 0
          ? { details: detailsParts.join(" / ") }
          : {}),
      });
    },
  );
};
