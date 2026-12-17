import bcrypt from "bcryptjs";
import { config } from "./config.js";
import type { Role } from "./roles.js";

export interface User {
  username: string;
  passwordHash: string;
  role: Role;
}

export const users: User[] = config.USERS_JSON;

export function findUserByUsername(username: string): User | undefined {
  return users.find((u) => u.username === username);
}

export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
