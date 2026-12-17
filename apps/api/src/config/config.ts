import "dotenv/config";
import { z } from "zod";
import { Role } from "./roles.js";

const userSchema = z.object({
  username: z.string().min(1),
  passwordHash: z.string().min(1),
  role: z.nativeEnum(Role),
});

const usersJsonSchema = z
  .string()
  .transform((s, ctx) => {
    try {
      return JSON.parse(s);
    } catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "USERS_JSON: invalid JSON",
      });
      return z.NEVER;
    }
  })
  .pipe(z.array(userSchema).min(1));

const configSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  HOST: z.string().default("0.0.0.0"),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string(),
  JWT_SECRET: z.string().min(1),
  JWT_EXPIRES_IN: z.string().default("24h"),
  USERS_JSON: usersJsonSchema,
});

export type Config = z.infer<typeof configSchema>;

export const config = configSchema.parse(process.env);
