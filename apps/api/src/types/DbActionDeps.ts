import type { FastifyBaseLogger } from "fastify";

export type DbActionDeps = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any;
  logger: FastifyBaseLogger;
};
