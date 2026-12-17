import type { preHandlerAsyncHookHandler } from "fastify";

export function requireRole(...roles: string[]): preHandlerAsyncHookHandler {
  return async (request, reply) => {
    if (!roles.includes(request.user.role)) {
      return reply.code(403).send({
        error: "Forbidden",
        message: `Requires role: ${roles.join(" | ")}`,
      });
    }
  };
}
