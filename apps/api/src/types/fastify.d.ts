import "fastify";
import { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Database } from "../db/Database.js";
import type { Config } from "../config/config.js";

declare module "fastify" {
  interface FastifyInstance {
    db: NodePgDatabase<typeof Database>;
    config: Config;
    authenticate: (
      request: FastifyRequest,
      reply: FastifyReply,
    ) => Promise<void>;
  }

  interface FastifyRequest {
    user: {
      username: string;
      role: string;
    };
  }
}
