import type { FastifyPluginAsync } from "fastify";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { Role } from "../../config/roles.js";
import { findUserByUsername, verifyPassword } from "../../config/users.js";

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

const roleSchema = z.enum([Role.ADMIN, Role.LABORANT, Role.MONITOR]);

export const authRoute: FastifyPluginAsync = async (fastify) => {
  const config = fastify.config;

  fastify.post(
    "/auth/login",
    {
      schema: {
        tags: ["auth"],
        body: loginSchema,
        response: {
          200: z.object({
            token: z.string(),
            user: z.object({
              username: z.string(),
              role: roleSchema,
            }),
          }),
          401: z.object({ error: z.string() }),
        },
      },
    },
    async (request, reply) => {
      const { username, password } = request.body as z.infer<
        typeof loginSchema
      >;
      const user = findUserByUsername(username);
      if (!user) {
        reply.status(401).send({ error: "Invalid username or password" });
        return;
      }
      const ok = await verifyPassword(password, user.passwordHash);
      if (!ok) {
        reply.status(401).send({ error: "Invalid username or password" });
        return;
      }
      const token = jwt.sign(
        { username: user.username, role: user.role },
        config.JWT_SECRET,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        { expiresIn: config.JWT_EXPIRES_IN } as any,
      );
      return {
        token,
        user: { username: user.username, role: user.role },
      };
    },
  );

  fastify.get(
    "/auth/me",
    {
      schema: {
        tags: ["auth"],
        response: {
          200: z.object({ username: z.string(), role: roleSchema }),
          401: z.object({ error: z.string() }),
        },
        security: [{ bearerAuth: [] }],
      },
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      return {
        username: request.user.username,
        role: request.user.role as z.infer<typeof roleSchema>,
      };
    },
  );
};
