import type { FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";
import jwt from "jsonwebtoken";
import type { Config } from "../../config/config.js";

interface AuthPluginOptions {
  config: Config;
}

const authPlugin: FastifyPluginAsync<AuthPluginOptions> = async (
  fastify,
  opts,
) => {
  fastify.decorate("authenticate", async (request, reply) => {
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      reply
        .status(401)
        .send({ error: "Missing or invalid authorization header" });
      return;
    }

    const token = authHeader.substring(7);

    try {
      const decoded = jwt.verify(token, opts.config.JWT_SECRET) as {
        username: string;
        role?: string;
      };

      request.user = {
        username: decoded.username,
        role: decoded.role ?? "monitor",
      };
    } catch (_error) {
      reply.status(401).send({ error: "Invalid or expired token" });
      return;
    }
  });
};

export default fp(authPlugin);
